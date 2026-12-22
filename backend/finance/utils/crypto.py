import base64
import hashlib
import re
from cryptography.fernet import Fernet
from django.conf import settings
from django.core.exceptions import ValidationError


UPI_REGEX = re.compile(r"^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$")
IFSC_REGEX = re.compile(r"^[A-Z]{4}0[A-Z0-9]{6}$")
ACCOUNT_NUM_REGEX = re.compile(r"^[0-9]{9,18}$")


def _get_fernet() -> Fernet:
    """Derive a deterministic Fernet key from BANK_ENCRYPTION_KEY or Django SECRET_KEY."""
    raw = getattr(settings, "BANK_ENCRYPTION_KEY", "") or settings.SECRET_KEY
    digest = hashlib.sha256(raw.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_sensitive_value(value: str) -> str:
    if not value:
        return ""
    return _get_fernet().encrypt(value.strip().encode("utf-8")).decode("utf-8")


def decrypt_sensitive_value(token: str) -> str:
    if not token:
        return ""
    return _get_fernet().decrypt(token.encode("utf-8")).decode("utf-8")


def mask_account_number(account_number: str) -> str:
    clean = (account_number or "").strip()
    if len(clean) <= 4:
        return "*" * len(clean)
    return f"{'*' * (len(clean) - 4)}{clean[-4:]}"


def validate_upi_id(value: str) -> str:
    clean = (value or "").strip()
    if clean and not UPI_REGEX.match(clean):
        raise ValidationError("Invalid UPI ID format (expected e.g. name@bank).")
    return clean


def validate_ifsc_code(value: str) -> str:
    clean = (value or "").strip().upper()
    if not IFSC_REGEX.match(clean):
        raise ValidationError("Invalid IFSC code (expected 11 chars, e.g. SBIN0001234).")
    return clean


def validate_bank_account_number(value: str) -> str:
    clean = (value or "").strip()
    if not ACCOUNT_NUM_REGEX.match(clean):
        raise ValidationError("Bank account number must contain 9 to 18 digits.")
    return clean
