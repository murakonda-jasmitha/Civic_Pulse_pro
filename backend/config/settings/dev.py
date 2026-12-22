from .base import *  # noqa: F401, F403
import os
import certifi

DEBUG = True
ALLOWED_HOSTS = [
    h.strip()
    for h in os.getenv("ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")
    if h.strip()
]

DB_ENGINE = os.getenv("DB_ENGINE", "mysql").lower()

if DB_ENGINE == "sqlite":
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }
else:
    db_host = os.getenv("DB_HOST", "127.0.0.1")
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
        if ("tidbcloud.com" in db_host.lower() or DB_ENGINE == "tidb")
        else "django.db.backends.mysql"
    )

    DATABASES = {
        "default": {
            "ENGINE": engine,
            "NAME": os.getenv("DB_NAME", "civicpulse_db"),
            "USER": os.getenv("DB_USER", "root"),
            "PASSWORD": os.getenv("DB_PASSWORD", ""),
            "HOST": db_host,
            "PORT": os.getenv("DB_PORT", "3306"),
            "OPTIONS": mysql_options,
        }
    }

CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
    ).split(",")
    if origin.strip()
]
CORS_ALLOW_CREDENTIALS = True
