from .base import *  # noqa: F401, F403
import os
import certifi

DEBUG = False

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

CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]
CORS_ALLOW_CREDENTIALS = True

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
