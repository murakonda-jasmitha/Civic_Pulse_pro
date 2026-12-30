import os
from pathlib import Path
import re
import requests
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.core.validators import validate_email
from dotenv import dotenv_values
from accounts.models import AdminAuditLog
from finance.models import WorkerBankAccount
from finance.services.gateway_service import get_payment_mode_status

MASK_SENTINEL = "••••••••••••"

ALLOWLISTED_KEYS = {
    "PAYMENT_MODE",
    "RAZORPAY_KEY_ID",
    "RAZORPAY_KEY_SECRET",
    "RAZORPAY_WEBHOOK_SECRET",
    "RAZORPAYX_ACCOUNT_NUMBER",
    "BANK_ENCRYPTION_KEY",
    "EMAIL_HOST",
    "EMAIL_PORT",
    "EMAIL_USE_TLS",
    "EMAIL_HOST_USER",
    "EMAIL_HOST_PASSWORD",
    "DEFAULT_FROM_EMAIL",
    "FRONTEND_URL",
    "GEMINI_API_KEY",
}

FORBIDDEN_SECURITY_KEYS = {
    "DEBUG",
    "SECRET_KEY",
    "ALLOWED_HOSTS",
    "DB_ENGINE",
    "DB_NAME",
    "DB_USER",
    "DB_PASSWORD",
    "DB_HOST",
    "DB_PORT",
    "DB_SSL",
    "CORS_ALLOWED_ORIGINS",
    "CSRF_TRUSTED_ORIGINS",
    "ALLOW_LIVE_PAYMENTS",
    "DJANGO_SETTINGS_MODULE",
}

SECRET_KEYS = {
    "RAZORPAY_KEY_SECRET",
    "RAZORPAY_WEBHOOK_SECRET",
    "BANK_ENCRYPTION_KEY",
    "EMAIL_HOST_PASSWORD",
    "GEMINI_API_KEY",
}


def _mask_partial(val: str, visible_prefix: int = 4, visible_suffix: int = 4) -> str:
    clean = (val or "").strip()
    if not clean:
        return ""
    if len(clean) <= visible_prefix + visible_suffix:
        return "*" * len(clean)
    return f"{clean[:visible_prefix]}****{clean[-visible_suffix:]}"


def _get_env_path() -> Path:
    return Path(getattr(settings, "ENV_FILE_PATH", settings.BASE_DIR / ".env"))


def _is_env_writable(path: Path) -> bool:
    if path.exists():
        return os.access(path, os.W_OK)
    return os.access(path.parent, os.W_OK)


def build_system_config_snapshot() -> dict:
    """Return masked configuration status and audit diagnostics without ever exposing secret values."""
    pay_status = get_payment_mode_status()
    rzp_id = getattr(settings, "RAZORPAY_KEY_ID", "") or ""
    rzp_secret = getattr(settings, "RAZORPAY_KEY_SECRET", "") or ""
    rzp_wh = getattr(settings, "RAZORPAY_WEBHOOK_SECRET", "") or ""
    rzpx_acc = getattr(settings, "RAZORPAYX_ACCOUNT_NUMBER", "") or ""
    bank_key = getattr(settings, "BANK_ENCRYPTION_KEY", "") or ""
    email_host = getattr(settings, "EMAIL_HOST", "") or ""
    email_port = int(getattr(settings, "EMAIL_PORT", 587) or 587)
    email_tls = bool(getattr(settings, "EMAIL_USE_TLS", True))
    email_user = getattr(settings, "EMAIL_HOST_USER", "") or ""
    email_pass = getattr(settings, "EMAIL_HOST_PASSWORD", "") or ""
    default_from = getattr(settings, "DEFAULT_FROM_EMAIL", "") or ""
    frontend_url = getattr(settings, "FRONTEND_URL", "http://localhost:5173") or ""
    gemini_key = getattr(settings, "GEMINI_API_KEY", "") or ""

    encrypted_bank_count = WorkerBankAccount.objects.exclude(
        encrypted_account_number=""
    ).count()
    bank_key_locked = bool(bank_key) or encrypted_bank_count > 0

    env_path = _get_env_path()
    file_vals = dotenv_values(env_path) if env_path.exists() else {}

    def _audit_row(key: str, required_for: str, configured: bool, valid: bool = True, note: str = "") -> dict:
        return {
            "key": key,
            "required_for": required_for,
            "status": "INVALID" if (configured and not valid) else ("CONFIGURED" if configured else "MISSING"),
            "in_env_file": bool((file_vals.get(key) or "").strip()),
            "note": note,
        }

    db_cfg = settings.DATABASES.get("default", {})
    db_host = str(db_cfg.get("HOST", "") or "")
    db_ssl_active = bool((db_cfg.get("OPTIONS") or {}).get("ssl"))

    audit_items = [
        _audit_row("PAYMENT_MODE", "Payment gateway mode separation", True, pay_status["payment_mode"] in ("SANDBOX", "TEST", "LIVE"), f"Active: {pay_status['payment_mode']}"),
        _audit_row("ALLOW_LIVE_PAYMENTS", "Explicit approval flag for live charges", True, True, f"Enabled: {bool(getattr(settings, 'ALLOW_LIVE_PAYMENTS', False))}"),
        _audit_row("RAZORPAY_KEY_ID", "Razorpay Test/Live orders", bool(rzp_id), not rzp_id or rzp_id.startswith(("rzp_test_", "rzp_live_")), "Optional in SANDBOX; required in TEST"),
        _audit_row("RAZORPAY_KEY_SECRET", "Razorpay signature verification", bool(rzp_secret)),
        _audit_row("RAZORPAY_WEBHOOK_SECRET", "Webhook HMAC validation (fail-closed)", bool(rzp_wh)),
        _audit_row("RAZORPAYX_ACCOUNT_NUMBER", "RazorpayX payouts (optional in sandbox)", bool(rzpx_acc)),
        _audit_row("BANK_ENCRYPTION_KEY", "Dedicated Fernet key for bank numbers", bool(bank_key), not bank_key or len(bank_key) >= 32, "Fallback uses SECRET_KEY when empty"),
        _audit_row("EMAIL_HOST", "Production SMTP email delivery", bool(email_host), True, "Console backend active when empty"),
        _audit_row("EMAIL_PORT", "SMTP port (587 TLS / 465 SSL)", bool(email_port), 1 <= email_port <= 65535),
        _audit_row("EMAIL_HOST_USER", "SMTP authentication username", bool(email_user)),
        _audit_row("EMAIL_HOST_PASSWORD", "SMTP authentication app password", bool(email_pass)),
        _audit_row("DEFAULT_FROM_EMAIL", "Verified sender address", bool(default_from)),
        _audit_row("FRONTEND_URL", "Password setup & tracking links", bool(frontend_url), frontend_url.startswith(("http://", "https://"))),
        _audit_row("GEMINI_API_KEY", "Optional AI complaint analyzer", bool(gemini_key), True, "Rule-based NLP fallback active when empty"),
    ]

    return {
        "payment": {
            "payment_mode": pay_status["payment_mode"],
            "allow_live_payments": bool(getattr(settings, "ALLOW_LIVE_PAYMENTS", False)),
            "razorpay_key_id": _mask_partial(rzp_id, 9, 4) if rzp_id else "",
            "razorpay_key_id_configured": bool(rzp_id),
            "razorpay_key_secret_configured": bool(rzp_secret),
            "razorpay_webhook_secret_configured": bool(rzp_wh),
            "razorpay_active": pay_status["razorpay_active"],
            "live_activation_locked": True,
        },
        "razorpayx": {
            "razorpayx_account_number_masked": _mask_partial(rzpx_acc, 2, 4) if rzpx_acc else "",
            "razorpayx_account_number_configured": bool(rzpx_acc),
            "payout_mode": "RAZORPAYX" if pay_status["razorpayx_active"] else "SANDBOX_PAYOUT",
        },
        "bank_encryption": {
            "bank_encryption_key_configured": bool(bank_key),
            "existing_encrypted_accounts_count": encrypted_bank_count,
            "encryption_key_locked": bank_key_locked,
            "validation_status": (
                "DEDICATED_KEY_ACTIVE"
                if bank_key
                else ("FALLBACK_SECRET_KEY_IN_USE" if encrypted_bank_count else "NOT_CONFIGURED")
            ),
        },
        "email": {
            "email_host": email_host,
            "email_port": email_port,
            "email_use_tls": email_tls,
            "email_host_user": email_user,
            "email_host_password_configured": bool(email_pass),
            "default_from_email": default_from,
            "email_backend_mode": "SMTP" if email_host else "CONSOLE_FALLBACK",
        },
        "application": {
            "frontend_url": frontend_url,
            "gemini_api_key_configured": bool(gemini_key),
            "debug_mode": bool(getattr(settings, "DEBUG", False)),
            "database_engine": "TiDB / MySQL" if "mysql" in str(db_cfg.get("ENGINE", "")) or "tidb" in str(db_cfg.get("ENGINE", "")) else "SQLite",
            "tidb_ssl_active": db_ssl_active or ("tidbcloud.com" in db_host.lower()),
            "env_file_writable": _is_env_writable(env_path),
            "restart_notes": [
                "Updates save to backend/.env (when writable locally) and apply immediately in the active single process for Razorpay, Payment Mode, Email, and Frontend URL.",
                "Multi-worker production servers (Gunicorn/Render) require syncing environment variables in the Render dashboard and redeploying/restarting workers.",
                "Database settings, SECRET_KEY, ALLOWED_HOSTS, CORS, and ALLOW_LIVE_PAYMENTS cannot be edited via this UI for security.",
            ],
        },
        "audit_items": audit_items,
    }


def _write_env_updates(env_path: Path, updates: dict[str, str]) -> bool:
    """Safely update allowlisted key=value pairs in .env while preserving comments and unrelated secrets."""
    if not _is_env_writable(env_path):
        return False

    existing_lines = (
        env_path.read_text(encoding="utf-8").splitlines()
        if env_path.exists()
        else []
    )
    remaining = dict(updates)
    new_lines: list[str] = []

    for line in existing_lines:
        stripped = line.strip()
        if stripped and not stripped.startswith("#") and "=" in line:
            key = line.split("=", 1)[0].strip()
            if key in remaining:
                val = remaining.pop(key)
                # Prevent newline injection
                safe_val = str(val).replace("\r", "").replace("\n", "")
                new_lines.append(f"{key}={safe_val}")
                continue
        new_lines.append(line)

    if remaining:
        if new_lines and new_lines[-1].strip():
            new_lines.append("")
        for key, val in remaining.items():
            safe_val = str(val).replace("\r", "").replace("\n", "")
            new_lines.append(f"{key}={safe_val}")

    env_path.write_text("\n".join(new_lines) + "\n", encoding="utf-8")
    return True


def _apply_runtime_settings(updates: dict[str, str]) -> None:
    """Synchronize allowlisted values onto os.environ and active Django settings."""
    for key, val in updates.items():
        os.environ[key] = val
        if key == "EMAIL_PORT":
            settings.EMAIL_PORT = int(val)
        elif key == "EMAIL_USE_TLS":
            settings.EMAIL_USE_TLS = val.lower() in ("true", "1", "yes")
        else:
            setattr(settings, key, val)

    host_now = (getattr(settings, "EMAIL_HOST", "") or "").strip()
    settings.EMAIL_BACKEND = (
        "django.core.mail.backends.smtp.EmailBackend"
        if host_now
        else "django.core.mail.backends.console.EmailBackend"
    )


def update_system_config(*, payload: dict, admin_user) -> dict:
    """Validate and apply Admin-only integration configuration updates safely."""
    if not payload.get("confirmed"):
        raise ValidationError("Explicit confirmation (confirmed=true) is required before updating system credentials.")

    forbidden_attempted = sorted(k for k in payload.keys() if k.upper() in FORBIDDEN_SECURITY_KEYS)
    if forbidden_attempted:
        raise ValidationError(
            f"Security-critical settings cannot be modified via the UI: {', '.join(forbidden_attempted)}. Configure them directly in server environment variables."
        )

    updates: dict[str, str] = {}

    if "payment_mode" in payload:
        mode = str(payload["payment_mode"] or "").strip().upper()
        if mode == "LIVE":
            raise ValidationError(
                "Activating LIVE payment mode through the UI is disabled. Set PAYMENT_MODE=LIVE and ALLOW_LIVE_PAYMENTS=True directly in production environment variables after approval."
            )
        if mode not in ("SANDBOX", "TEST"):
            raise ValidationError("payment_mode must be SANDBOX or TEST.")
        updates["PAYMENT_MODE"] = mode

    key_mapping = {
        "razorpay_key_id": "RAZORPAY_KEY_ID",
        "razorpay_key_secret": "RAZORPAY_KEY_SECRET",
        "razorpay_webhook_secret": "RAZORPAY_WEBHOOK_SECRET",
        "razorpayx_account_number": "RAZORPAYX_ACCOUNT_NUMBER",
        "bank_encryption_key": "BANK_ENCRYPTION_KEY",
        "email_host": "EMAIL_HOST",
        "email_port": "EMAIL_PORT",
        "email_use_tls": "EMAIL_USE_TLS",
        "email_host_user": "EMAIL_HOST_USER",
        "email_host_password": "EMAIL_HOST_PASSWORD",
        "default_from_email": "DEFAULT_FROM_EMAIL",
        "frontend_url": "FRONTEND_URL",
        "gemini_api_key": "GEMINI_API_KEY",
    }

    for field, env_key in key_mapping.items():
        if field not in payload:
            continue
        raw = payload[field]
        if raw is None:
            continue
        if isinstance(raw, bool):
            updates[env_key] = "True" if raw else "False"
            continue
        val = str(raw).strip()
        if "\n" in val or "\r" in val:
            raise ValidationError(f"Invalid newline character in {field}.")
        # Keep existing secret if left empty or masked sentinel
        if env_key in SECRET_KEYS and (val == "" or val == MASK_SENTINEL):
            continue
        if env_key == "RAZORPAY_KEY_ID" and (val == "" or "****" in val):
            continue
        if env_key == "RAZORPAYX_ACCOUNT_NUMBER" and (val == "" or "****" in val):
            continue
        updates[env_key] = val

    # Clear-field support (never permitted for BANK_ENCRYPTION_KEY)
    clear_fields = payload.get("clear_fields") or []
    for cf in clear_fields:
        env_k = key_mapping.get(cf)
        if env_k == "BANK_ENCRYPTION_KEY":
            raise ValidationError("BANK_ENCRYPTION_KEY cannot be cleared or overwritten from the UI.")
        if env_k:
            updates[env_k] = ""

    # Field-specific validation
    next_rzp_id = updates.get("RAZORPAY_KEY_ID", getattr(settings, "RAZORPAY_KEY_ID", ""))
    next_rzp_secret = updates.get("RAZORPAY_KEY_SECRET", getattr(settings, "RAZORPAY_KEY_SECRET", ""))
    next_mode = updates.get("PAYMENT_MODE", getattr(settings, "PAYMENT_MODE", "SANDBOX"))

    if next_rzp_id.startswith("rzp_live_"):
        raise ValidationError("Live Razorpay keys (rzp_live_*) cannot be saved from the Admin UI.")
    if next_rzp_id and not next_rzp_id.startswith("rzp_test_"):
        raise ValidationError("Razorpay Key ID must begin with 'rzp_test_' for Test Mode.")
    if next_mode == "TEST" and (not next_rzp_id or not next_rzp_secret):
        raise ValidationError("TEST payment mode requires both a valid Razorpay Test Key ID and Key Secret.")

    if "BANK_ENCRYPTION_KEY" in updates:
        existing_key = getattr(settings, "BANK_ENCRYPTION_KEY", "") or ""
        existing_rows = WorkerBankAccount.objects.exclude(encrypted_account_number="").exists()
        if existing_key or existing_rows:
            raise ValidationError(
                "Cannot overwrite BANK_ENCRYPTION_KEY while an encryption key or encrypted bank records already exist."
            )
        if len(updates["BANK_ENCRYPTION_KEY"]) < 32:
            raise ValidationError("BANK_ENCRYPTION_KEY must be at least 32 characters.")

    if "EMAIL_PORT" in updates:
        try:
            port_int = int(updates["EMAIL_PORT"])
            if not (1 <= port_int <= 65535):
                raise ValueError
        except ValueError:
            raise ValidationError("EMAIL_PORT must be an integer between 1 and 65535.")

    if "FRONTEND_URL" in updates:
        f_url = updates["FRONTEND_URL"].rstrip("/")
        if not re.match(r"^https?://[^\s]+$", f_url):
            raise ValidationError("FRONTEND_URL must be a valid http:// or https:// URL.")
        updates["FRONTEND_URL"] = f_url

    if "DEFAULT_FROM_EMAIL" in updates and updates["DEFAULT_FROM_EMAIL"]:
        addr = updates["DEFAULT_FROM_EMAIL"]
        match = re.search(r"<([^>]+)>", addr)
        validate_email(match.group(1) if match else addr)

    persisted_to_file = False
    if updates:
        persisted_to_file = _write_env_updates(_get_env_path(), updates)
        _apply_runtime_settings(updates)
        AdminAuditLog.objects.create(
            actor=admin_user,
            action="SYSTEM_CONFIG_UPDATED",
            target_type="SystemConfig",
            target_id="environment",
            details={
                "updated_keys": sorted(updates.keys()),
                "persisted_to_env_file": persisted_to_file,
            },
        )

    return {
        "updated_keys": sorted(updates.keys()),
        "persisted_to_env_file": persisted_to_file,
        "restart_required": not persisted_to_file or not getattr(settings, "DEBUG", False),
        "config": build_system_config_snapshot(),
    }


def run_smtp_test(recipient_email: str) -> dict:
    """Send a safe diagnostic email using active Django email configuration."""
    validate_email(recipient_email)
    host = (getattr(settings, "EMAIL_HOST", "") or "").strip()
    backend = getattr(settings, "EMAIL_BACKEND", "")
    sender = getattr(settings, "DEFAULT_FROM_EMAIL", "CivicPulse <noreply@civicpulse.gov.in>")

    send_mail(
        subject="CivicPulse 2.0 — SMTP Configuration Test",
        message=(
            "This diagnostic email confirms CivicPulse 2.0 email delivery configuration is working.\n"
            f"Backend: {'SMTP' if host else 'Local Console / Test Backend'}\n"
            f"Sender: {sender}\n"
        ),
        from_email=sender,
        recipient_list=[recipient_email],
        fail_silently=False,
    )
    return {
        "sent": True,
        "mode": "SMTP" if host else "CONSOLE_OR_TEST_BACKEND",
        "backend": backend,
        "host": host or "(local console)",
        "port": getattr(settings, "EMAIL_PORT", 587),
        "tls": bool(getattr(settings, "EMAIL_USE_TLS", True)),
        "sender": sender,
        "recipient": recipient_email,
    }


def run_razorpay_test_connection_check() -> dict:
    """
    Safely verify Razorpay TEST credentials against Razorpay Orders GET endpoint
    without creating any order, payment, or payout.
    """
    status_info = get_payment_mode_status()
    mode = status_info["payment_mode"]
    key_id = getattr(settings, "RAZORPAY_KEY_ID", "") or ""
    key_secret = getattr(settings, "RAZORPAY_KEY_SECRET", "") or ""

    if mode == "LIVE" or key_id.startswith("rzp_live_"):
        raise ValidationError("Connection check is restricted to Razorpay TEST credentials only.")

    if not key_id or not key_secret:
        return {
            "connected": False,
            "mode": mode,
            "detail": "Razorpay Test Key ID and Key Secret are not configured yet (SANDBOX_HMAC active).",
        }

    resp = requests.get(
        "https://api.razorpay.com/v1/orders",
        params={"count": 1},
        auth=(key_id, key_secret),
        timeout=10,
    )
    if resp.status_code == 200:
        return {
            "connected": True,
            "mode": mode,
            "detail": "Authenticated successfully with Razorpay Test Orders API (read-only ping).",
            "webhook_secret_configured": status_info["webhook_secret_configured"],
            "razorpayx_configured": status_info["razorpayx_active"],
        }
    if resp.status_code == 401:
        raise ValidationError("Razorpay authentication failed (401). Verify Test Key ID and Key Secret.")
    resp.raise_for_status()
    return {"connected": False, "mode": mode, "detail": f"Unexpected status {resp.status_code}"}
