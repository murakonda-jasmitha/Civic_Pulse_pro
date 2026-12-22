import os
from django.conf import settings
from django.core.exceptions import ValidationError
from PIL import Image, UnidentifiedImageError


def validate_uploaded_image(file_obj):
    """Validate uploaded image extension, max size, and binary integrity via Pillow."""
    if not file_obj:
        return

    max_mb = getattr(settings, "MAX_UPLOAD_IMAGE_SIZE_MB", 5)
    max_bytes = max_mb * 1024 * 1024
    if file_obj.size > max_bytes:
        raise ValidationError(f"Image size must not exceed {max_mb} MB.")

    ext = os.path.splitext(file_obj.name)[1].lower()
    allowed = getattr(settings, "ALLOWED_IMAGE_EXTENSIONS", [".jpg", ".jpeg", ".png", ".webp"])
    if ext not in allowed:
        raise ValidationError(
            f"Unsupported image format '{ext}'. Allowed formats: {', '.join(allowed)}."
        )

    pos = file_obj.tell() if hasattr(file_obj, "tell") else 0
    try:
        img = Image.open(file_obj)
        img.verify()
    except (UnidentifiedImageError, Exception) as exc:
        raise ValidationError("Uploaded file is not a valid image.") from exc
    finally:
        if hasattr(file_obj, "seek"):
            file_obj.seek(pos)
