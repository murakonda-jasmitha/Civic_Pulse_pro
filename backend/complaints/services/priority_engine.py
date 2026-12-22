from typing import Optional
from django.utils import timezone


SEVERITY_KEYWORDS = {
    "collapsed": 25,
    "collapse": 25,
    "open manhole": 30,
    "manhole": 25,
    "live wire": 30,
    "electrocution": 30,
    "sparking": 25,
    "burst": 22,
    "flooding": 22,
    "flooded": 20,
    "sewage": 20,
    "overflow": 18,
    "deep": 15,
    "huge": 15,
    "major": 15,
    "broken": 12,
    "blocked": 12,
    "damaged": 10,
    "leakage": 10,
    "dark": 10,
    "garbage": 8,
}

SAFETY_KEYWORDS = {
    "open manhole": 35,
    "manhole": 28,
    "live wire": 35,
    "electric": 25,
    "spark": 25,
    "accident": 25,
    "injury": 25,
    "children": 20,
    "school": 20,
    "hospital": 22,
    "elderly": 15,
    "traffic": 18,
    "collision": 22,
    "dark": 15,
    "slippery": 15,
    "emergency": 25,
    "danger": 20,
    "hazard": 20,
    "missing cover": 25,
}

LOCATION_EXPOSURE_MAP = {
    "SCHOOL_HOSPITAL": 88.0,
    "MAIN_ROAD": 80.0,
    "COMMERCIAL": 72.0,
    "RESIDENTIAL": 52.0,
    "INDUSTRIAL": 44.0,
}


def clamp(value: float, minimum: float = 0.0, maximum: float = 100.0) -> float:
    return max(minimum, min(maximum, round(float(value), 2)))


def classify_priority_score(score: float) -> str:
    if score >= 80:
        return "CRITICAL"
    if score >= 60:
        return "HIGH"
    if score >= 35:
        return "MEDIUM"
    return "LOW"


def calculate_priority_metrics(
    complaint,
    *,
    severity_override: Optional[float] = None,
) -> dict:
    """
    Calculate the 5-factor explainable heuristic priority score for a complaint:
    Priority Score = 0.30*Severity + 0.25*SafetyRisk + 0.20*Exposure + 0.15*Community + 0.10*Age
    """
    text = f"{complaint.title} {complaint.description}".lower()
    category = complaint.category

    # 1. Severity (30%)
    base_sev = float(getattr(category, "base_severity", 50) or 50)
    sev_boost = 0.0
    matched_sev = []
    for kw, pts in SEVERITY_KEYWORDS.items():
        if kw in text:
            sev_boost += pts * 0.6
            matched_sev.append(kw)
    if severity_override is not None:
        severity = clamp(severity_override)
    else:
        severity = clamp(base_sev + min(40.0, sev_boost))

    # 2. Public safety risk (25%)
    base_risk = float(getattr(category, "base_safety_risk", 45) or 45)
    risk_boost = 0.0
    matched_risk = []
    for kw, pts in SAFETY_KEYWORDS.items():
        if kw in text:
            risk_boost += pts * 0.65
            matched_risk.append(kw)
    if complaint.near_sensitive_zone:
        risk_boost += 18.0
    safety_risk = clamp(base_risk + min(45.0, risk_boost))

    # 3. Public exposure (20%)
    base_exposure = LOCATION_EXPOSURE_MAP.get(complaint.location_type, 52.0)
    if complaint.near_sensitive_zone:
        base_exposure += 10.0
    linked_count = (
        complaint.linked_duplicates.count() if complaint.pk else 0
    )
    exposure = clamp(base_exposure + min(15.0, linked_count * 5.0))

    # 4. Community confirmation (15%)
    if complaint.pk:
        verifications = complaint.verifications.all()
        confirmed_count = sum(1 for v in verifications if v.verification_type == "CONFIRMED")
        worsened_count = sum(1 for v in verifications if v.verification_type == "WORSENED")
        not_exists_count = sum(1 for v in verifications if v.verification_type == "NOT_EXISTS")
        raw_comm = (
            confirmed_count * 18.0
            + worsened_count * 26.0
            + linked_count * 15.0
            - not_exists_count * 15.0
        )
        community = clamp(raw_comm)
    else:
        confirmed_count = 0
        worsened_count = 0
        not_exists_count = 0
        community = 0.0

    # 5. Complaint age (10%)
    if complaint.pk and complaint.created_at:
        if complaint.status == "CLOSED":
            ref_time = complaint.closed_at or complaint.updated_at or timezone.now()
        else:
            ref_time = timezone.now()
        hours_open = max(0.0, (ref_time - complaint.created_at).total_seconds() / 3600.0)
        age = clamp((hours_open / 168.0) * 100.0)  # 7 days (168h) saturates to 100
    else:
        hours_open = 0.0
        age = 0.0

    weighted_severity = round(severity * 0.30, 2)
    weighted_safety = round(safety_risk * 0.25, 2)
    weighted_exposure = round(exposure * 0.20, 2)
    weighted_community = round(community * 0.15, 2)
    weighted_age = round(age * 0.10, 2)

    total_score = clamp(
        weighted_severity
        + weighted_safety
        + weighted_exposure
        + weighted_community
        + weighted_age
    )
    level = classify_priority_score(total_score)

    sev_reason = (
        f"Category '{category.name}' baseline ({base_sev:.0f})"
        + (f" + severity indicators ({', '.join(matched_sev[:3])})" if matched_sev else "")
    )
    risk_reason = (
        f"Category risk baseline ({base_risk:.0f})"
        + (" + sensitive zone proximity" if complaint.near_sensitive_zone else "")
        + (f" + hazard terms ({', '.join(matched_risk[:3])})" if matched_risk else "")
    )
    exp_reason = (
        f"Location zone '{complaint.get_location_type_display() if hasattr(complaint, 'get_location_type_display') else complaint.location_type}'"
        + (f" + {linked_count} linked duplicate(s)" if linked_count else "")
    )
    comm_reason = (
        f"{confirmed_count} confirmation(s), {worsened_count} worsened report(s), "
        f"{linked_count} duplicate link(s), {not_exists_count} resolved-claim(s)"
    )
    age_reason = f"{hours_open:.1f} hours elapsed since submission (168h scale)"

    explanation = {
        "formula": "Priority Score = (Severity * 0.30) + (Safety Risk * 0.25) + (Exposure * 0.20) + (Community * 0.15) + (Age * 0.10)",
        "total_score": total_score,
        "recommended_level": level,
        "factors": [
            {
                "key": "severity",
                "label": "Severity",
                "weight": 0.30,
                "score": severity,
                "weighted_contribution": weighted_severity,
                "reason": sev_reason,
            },
            {
                "key": "safety_risk",
                "label": "Public Safety Risk",
                "weight": 0.25,
                "score": safety_risk,
                "weighted_contribution": weighted_safety,
                "reason": risk_reason,
            },
            {
                "key": "exposure",
                "label": "Public Exposure",
                "weight": 0.20,
                "score": exposure,
                "weighted_contribution": weighted_exposure,
                "reason": exp_reason,
            },
            {
                "key": "community",
                "label": "Community Confirmation",
                "weight": 0.15,
                "score": community,
                "weighted_contribution": weighted_community,
                "reason": comm_reason,
            },
            {
                "key": "age",
                "label": "Complaint Age",
                "weight": 0.10,
                "score": age,
                "weighted_contribution": weighted_age,
                "reason": age_reason,
            },
        ],
        "summary": (
            f"Recommended priority is {level} ({total_score:.1f}/100), driven primarily by "
            f"severity ({severity:.0f}/100), public safety risk ({safety_risk:.0f}/100), "
            f"and public exposure ({exposure:.0f}/100)."
        ),
        "disclaimer": (
            "Heuristic decision-support score computed from weighted operational factors; "
            "it is not a scientifically validated physical hazard prediction."
        ),
    }

    return {
        "priority_score": total_score,
        "priority_level": level,
        "severity_score": severity,
        "safety_risk_score": safety_risk,
        "exposure_score": exposure,
        "community_score": community,
        "age_score": age,
        "priority_explanation": explanation,
    }


def recalculate_and_save_priority(complaint, *, severity_override: Optional[float] = None):
    metrics = calculate_priority_metrics(complaint, severity_override=severity_override)
    for field, value in metrics.items():
        setattr(complaint, field, value)
    return metrics
