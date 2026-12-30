from .base import *  # noqa: F401, F403
import os
import certifi
from django.core.exceptions import ImproperlyConfigured

DEBUG = False
SANDBOX_RETURN_RESET_TOKEN = False

ALLOWED_HOSTS = [
    h.strip()
    for h in os.getenv("ALLOWED_HOSTS", "").split(",")
    if h.strip()
]

db_host = os.environ.get("DB_HOST", "127.0.0.1")
use_ssl = (
    os.getenv("DB_SSL", "").lower() in ("true", "1", "yes")
    or "tidbcloud.com" in db_host.lower()
)
mysql_options = {
    "charset": "utf8mb4",
    "init_command": "SET sql_mode='STRICT_TRANS_TABLES'",
}
if use_ssl:
    mysql_options["ssl"] = {"ca": certifi.where()}

engine = (
    "config.db_backends.tidb"
    if ("tidbcloud.com" in db_host.lower() or os.getenv("DB_ENGINE", "").lower() == "tidb")
    else "django.db.backends.mysql"
)

DATABASES = {
    "default": {
        "ENGINE": engine,
        "NAME": os.environ.get("DB_NAME", "civicpulse_db"),
        "USER": os.environ.get("DB_USER", ""),
        "PASSWORD": os.environ.get("DB_PASSWORD", ""),
        "HOST": db_host,
        "PORT": os.environ.get("DB_PORT", "3306"),
        "CONN_MAX_AGE": 600,
        "OPTIONS": mysql_options,
    }
}

CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]
CORS_ALLOW_CREDENTIALS = True

CSRF_TRUSTED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CSRF_TRUSTED_ORIGINS", "").split(",")
    if origin.strip()
] or [o for o in CORS_ALLOWED_ORIGINS if o.startswith("https://")]

SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = os.getenv("SECURE_SSL_REDIRECT", "True").lower() == "true"
SECURE_HSTS_SECONDS = int(os.getenv("SECURE_HSTS_SECONDS", "31536000"))
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SESSION_COOKIE_SECURE = os.getenv("SESSION_COOKIE_SECURE", "True").lower() == "true"
CSRF_COOKIE_SECURE = os.getenv("CSRF_COOKIE_SECURE", "True").lower() == "true"
X_FRAME_OPTIONS = "DENY"

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "standard": {
            "format": "[{asctime}] {levelname} {name}: {message}",
            "style": "{",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "standard",
        },
    },
    "root": {
        "handlers": ["console"],
        "level": os.getenv("LOG_LEVEL", "INFO"),
    },
}


def validate_production_settings() -> None:
    """Reject insecure defaults or unapproved live payment configurations in production."""
    if os.getenv("SKIP_PROD_ENV_CHECK", "").lower() in ("true", "1", "yes"):
        return

    secret_key = os.getenv("SECRET_KEY", SECRET_KEY)
    bank_key = os.getenv("BANK_ENCRYPTION_KEY", BANK_ENCRYPTION_KEY).strip()
    rzp_id = os.getenv("RAZORPAY_KEY_ID", RAZORPAY_KEY_ID).strip()
    rzp_secret = os.getenv("RAZORPAY_KEY_SECRET", RAZORPAY_KEY_SECRET).strip()
    rzp_wh = os.getenv("RAZORPAY_WEBHOOK_SECRET", RAZORPAY_WEBHOOK_SECRET).strip()
    pay_mode = os.getenv("PAYMENT_MODE", PAYMENT_MODE).strip().upper()
    allow_live = os.getenv("ALLOW_LIVE_PAYMENTS", str(ALLOW_LIVE_PAYMENTS)).lower() in ("true", "1", "yes")

    insecure_secrets = {
        "",
        "dev-insecure-change-in-production-civicpulse",
        "replace-with-a-strong-random-secret-key",
        "CHANGE_ME_TO_A_RANDOM_DJANGO_SECRET_KEY",
    }
    if secret_key in insecure_secrets or len(secret_key) < 32:
        raise ImproperlyConfigured(
            "Production SECRET_KEY must be set to a random cryptographic secret (>= 32 chars)."
        )
    if not ALLOWED_HOSTS or "*" in ALLOWED_HOSTS:
        raise ImproperlyConfigured(
            "Production ALLOWED_HOSTS must explicitly list allowed domain names (not empty or '*')."
        )
    if not DATABASES["default"].get("PASSWORD"):
        raise ImproperlyConfigured("Production DB_PASSWORD must be configured.")
    if not bank_key or bank_key.startswith("CHANGE_ME"):
        raise ImproperlyConfigured(
            "Production BANK_ENCRYPTION_KEY must be configured separately from SECRET_KEY."
        )
    if rzp_id.startswith("rzp_live_") and (pay_mode != "LIVE" or not allow_live):
        raise ImproperlyConfigured(
            "Live Razorpay keys (rzp_live_*) require PAYMENT_MODE=LIVE and explicit ALLOW_LIVE_PAYMENTS=True."
        )
    if pay_mode == "LIVE":
        if not rzp_id.startswith("rzp_live_") or not rzp_secret or not rzp_wh:
            raise ImproperlyConfigured(
                "PAYMENT_MODE=LIVE requires rzp_live_* RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET."
            )


validate_production_settings()
