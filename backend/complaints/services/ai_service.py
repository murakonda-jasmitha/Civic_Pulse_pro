import json
import logging
import re
import requests
from django.conf import settings
from departments.models import IssueCategory

logger = logging.getLogger(__name__)


def _rule_based_analysis(title: str, description: str, categories) -> dict:
    """Deterministic keyword & risk-based classification fallback when Gemini API is absent."""
    text = f"{title} {description}".lower()
    tokens = set(re.findall(r"[a-z0-9]+", text))

    best_category = None
    best_score = -1
    matched_keywords = []

    for cat in categories:
        raw_kws = [k.strip().lower() for k in (cat.keywords or "").split(",") if k.strip()]
        cat_name_words = [w.lower() for w in cat.name.split() if len(w) > 2]
        candidates = raw_kws + cat_name_words
        hits = []
        score = 0
        for kw in candidates:
            if " " in kw and kw in text:
                score += 3
                hits.append(kw)
            elif kw in tokens or kw in text:
                score += 2
                hits.append(kw)
        if score > best_score:
            best_score = score
            best_category = cat
            matched_keywords = hits

    if not best_category and categories:
        best_category = categories[0]

    severity = float(best_category.base_severity) if best_category else 50.0
    urgent_terms = ["open manhole", "live wire", "collapsed", "flooding", "burst", "accident", "school", "hospital", "deep", "sparking"]
    urgent_hits = [term for term in urgent_terms if term in text]
    severity = min(100.0, severity + len(urgent_hits) * 12.0)

    clean_desc = description.strip()
    summary = (
        f"{title.strip()}: {clean_desc[:140]}{'...' if len(clean_desc) > 140 else ''}"
        if clean_desc
        else title.strip()
    )

    if matched_keywords:
        explanation = (
            f"Local rule engine matched terms ({', '.join(dict.fromkeys(matched_keywords[:5]))}) "
            f"to category '{best_category.name}' and routed to {best_category.department.name}."
        )
    else:
        explanation = (
            f"No exact keyword matches found; defaulted to '{best_category.name if best_category else 'General'}' "
            "for manual citizen review."
        )

    return {
        "analysis_source": "RULE_ENGINE",
        "suggested_category_id": best_category.id if best_category else None,
        "suggested_category_name": best_category.name if best_category else None,
        "suggested_department_id": best_category.department_id if best_category else None,
        "suggested_department_name": best_category.department.name if best_category else None,
        "suggested_severity": round(severity, 1),
        "summary": summary,
        "explanation": explanation,
        "confidence": "HIGH" if best_score >= 4 else ("MEDIUM" if best_score >= 2 else "LOW"),
        "disclaimer": "Automated rule-based recommendation requiring human review.",
    }


def analyze_complaint_text(title: str, description: str) -> dict:
    """
    Analyze complaint text using Google Gemini API when configured, with automatic
    fallback to the local deterministic rule-based classification engine.
    """
    categories = list(
        IssueCategory.objects.filter(is_active=True).select_related("department")
    )
    if not categories:
        return {
            "analysis_source": "RULE_ENGINE",
            "suggested_category_id": None,
            "suggested_category_name": None,
            "suggested_department_id": None,
            "suggested_department_name": None,
            "suggested_severity": 50.0,
            "summary": title[:160],
            "explanation": "No active issue categories are configured yet.",
            "confidence": "LOW",
            "disclaimer": "Automated recommendation requiring human review.",
        }

    api_key = getattr(settings, "GEMINI_API_KEY", "")
    model = getattr(settings, "GEMINI_MODEL", "gemini-2.0-flash")

    if not api_key:
        return _rule_based_analysis(title, description, categories)

    category_catalog = [
        {
            "id": c.id,
            "name": c.name,
            "department": c.department.name,
        }
        for c in categories
    ]

    prompt = (
        "You are a municipal civic triage assistant. Classify the citizen complaint into one of the "
        "allowed categories below and return ONLY valid JSON with keys: "
        "category_id (integer), summary (max 25 words), severity (number 0-100), explanation (max 35 words).\n\n"
        f"Allowed categories: {json.dumps(category_catalog)}\n"
        f"Complaint Title: {title}\n"
        f"Complaint Description: {description}\n"
    )

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    try:
        resp = requests.post(
            url,
            params={"key": api_key},
            json={
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2},
            },
            timeout=8,
        )
        resp.raise_for_status()
        payload = resp.json()
        raw_text = payload["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(raw_text)

        cat_id = int(parsed.get("category_id"))
        matched_cat = next((c for c in categories if c.id == cat_id), None)
        if not matched_cat:
            raise ValueError("Gemini returned an unrecognized category_id")

        sev = max(0.0, min(100.0, float(parsed.get("severity", matched_cat.base_severity))))
        return {
            "analysis_source": "GEMINI_API",
            "suggested_category_id": matched_cat.id,
            "suggested_category_name": matched_cat.name,
            "suggested_department_id": matched_cat.department_id,
            "suggested_department_name": matched_cat.department.name,
            "suggested_severity": round(sev, 1),
            "summary": str(parsed.get("summary", title))[:250],
            "explanation": str(parsed.get("explanation", "Classified via Gemini API."))[:400],
            "confidence": "HIGH",
            "disclaimer": "AI-assisted recommendation requiring human review.",
        }
    except Exception as exc:
        logger.warning("Gemini API unavailable or failed (%s); falling back to rule engine.", exc)
        fallback = _rule_based_analysis(title, description, categories)
        fallback["explanation"] += " (Gemini API unavailable; local rule engine used.)"
        return fallback
