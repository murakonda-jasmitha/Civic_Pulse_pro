import logging
from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger("civicpulse.accounts")


def _can_send_email() -> bool:
    return bool(getattr(settings, "EMAIL_BACKEND", ""))


def send_password_reset_email(user, token: str) -> bool:
    """Send password reset URL to the user's registered email address."""
    if not user or not user.email or not _can_send_email():
        return False

    reset_url = f"{settings.FRONTEND_URL}/worker/setup-password?token={token}"
    subject = "CivicPulse 2.0 — Password Reset Instructions"
    message = (
        f"Hello {user.get_full_name() or user.username},\n\n"
        f"Use the secure link below to reset your CivicPulse password (valid for 60 minutes):\n"
        f"{reset_url}\n\n"
        f"If you did not request this reset, you can safely ignore this message.\n"
    )
    try:
        send_mail(
            subject=subject,
            message=message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=False,
        )
        return True
    except Exception as exc:
        logger.warning("Failed sending password reset email to user_id=%s: %s", user.id, exc)
        return False


def send_worker_activation_email(worker, token: str) -> bool:
    """Send worker onboarding email with Worker ID and signed password-setup link."""
    if not worker or not worker.email or not _can_send_email():
        return False

    setup_url = f"{settings.FRONTEND_URL}/worker/setup-password?token={token}"
    subject = f"Welcome to CivicPulse Workers Portal — {worker.worker_code}"
    message = (
        f"Hello {worker.full_name},\n\n"
        f"Your CivicPulse municipal worker account and digital wallet have been created.\n"
        f"Department: {worker.department.name}\n"
        f"Worker ID: {worker.worker_code}\n\n"
        f"Set your personal password here (valid for 60 minutes):\n"
        f"{setup_url}\n\n"
        f"After setting your password, sign in at {settings.FRONTEND_URL}/worker/login.\n"
    )
    try:
        send_mail(
            subject=subject,
            message=message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[worker.email],
            fail_silently=False,
        )
        return True
    except Exception as exc:
        logger.warning("Failed sending worker activation email to %s: %s", worker.worker_code, exc)
        return False
