import logging
from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger("civicpulse.notifications.email")


def _can_send_email() -> bool:
    return bool(getattr(settings, "EMAIL_BACKEND", ""))


def _dispatch_email(*, subject: str, message: str, recipient_email: str, context: str) -> bool:
    if not recipient_email or not _can_send_email():
        return False
    try:
        send_mail(
            subject=subject,
            message=message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[recipient_email],
            fail_silently=False,
        )
        return True
    except Exception as exc:
        logger.warning("Email delivery failed (%s): %s", context, exc)
        return False


def send_registration_welcome_email(user) -> bool:
    """Send welcome & account verification confirmation to newly registered citizens."""
    if not user or not user.email:
        return False
    return _dispatch_email(
        subject="Welcome to CivicPulse 2.0 — Account Registered",
        message=(
            f"Hello {user.get_full_name() or user.username},\n\n"
            f"Your CivicPulse 2.0 citizen account ({user.username}) is now active.\n"
            f"Sign in anytime at {settings.FRONTEND_URL}/login to report civic issues, "
            f"verify community reports, or donate to municipal departments.\n"
        ),
        recipient_email=user.email,
        context=f"registration:user_id={user.id}",
    )


def send_password_reset_email(user, token: str) -> bool:
    """Send password reset URL to the user's registered email address."""
    if not user or not user.email:
        return False

    reset_url = f"{settings.FRONTEND_URL}/worker/setup-password?token={token}"
    return _dispatch_email(
        subject="CivicPulse 2.0 — Password Reset Instructions",
        message=(
            f"Hello {user.get_full_name() or user.username},\n\n"
            f"Use the secure link below to reset your CivicPulse password (valid for 60 minutes):\n"
            f"{reset_url}\n\n"
            f"If you did not request this reset, you can safely ignore this message.\n"
        ),
        recipient_email=user.email,
        context=f"password_reset:user_id={user.id}",
    )


def send_worker_activation_email(worker, token: str) -> bool:
    """Send worker onboarding email with Worker ID and signed password-setup link."""
    if not worker or not worker.email:
        return False

    setup_url = f"{settings.FRONTEND_URL}/worker/setup-password?token={token}"
    return _dispatch_email(
        subject=f"Welcome to CivicPulse Workers Portal — {worker.worker_code}",
        message=(
            f"Hello {worker.full_name},\n\n"
            f"Your CivicPulse municipal worker account and digital wallet have been created.\n"
            f"Department: {worker.department.name}\n"
            f"Worker ID: {worker.worker_code}\n\n"
            f"Set your personal password here (valid for 60 minutes):\n"
            f"{setup_url}\n\n"
            f"After setting your password, sign in at {settings.FRONTEND_URL}/worker/login.\n"
        ),
        recipient_email=worker.email,
        context=f"worker_activation:{worker.worker_code}",
    )


def send_donation_confirmation_email(donation) -> bool:
    """Send official confirmation & receipt details after verified department donation."""
    if not donation or not donation.donor_email:
        return False
    return _dispatch_email(
        subject=f"CivicPulse Donation Receipt — {donation.receipt_number or donation.transaction_id}",
        message=(
            f"Dear {donation.donor_name},\n\n"
            f"Thank you for supporting {donation.department.name} ({donation.department.code}).\n"
            f"Amount Verified & Credited: INR {donation.amount}\n"
            f"Transaction ID: {donation.transaction_id}\n"
            f"Receipt Number: {donation.receipt_number}\n"
            f"Gateway Payment ID: {donation.gateway_payment_id}\n\n"
            f"View your donation receipt anytime in CivicPulse at {settings.FRONTEND_URL}/donate.\n"
        ),
        recipient_email=donation.donor_email,
        context=f"donation:{donation.transaction_id}",
    )


def send_complaint_notification_email(recipient, complaint, title: str, message: str) -> bool:
    """Send non-blocking email alert for complaint status changes, assignments, and SLA escalations."""
    if not recipient or not getattr(recipient, "email", ""):
        return False
    return _dispatch_email(
        subject=f"CivicPulse Complaint Alert — {title}",
        message=(
            f"Hello {recipient.get_full_name() or recipient.username},\n\n"
            f"Reference ID: {complaint.reference_id}\n"
            f"Title: {complaint.title}\n"
            f"Status: {complaint.status}\n\n"
            f"{message}\n\n"
            f"Track details at {settings.FRONTEND_URL}/complaints/{complaint.id}\n"
        ),
        recipient_email=recipient.email,
        context=f"complaint:{complaint.reference_id}",
    )


def send_withdrawal_status_email(withdrawal) -> bool:
    """Send payout outcome email to the worker when settled, failed, rejected, or reversed."""
    if not withdrawal or not getattr(withdrawal.worker, "email", ""):
        return False
    return _dispatch_email(
        subject=f"CivicPulse Payout {withdrawal.status.title()} — {withdrawal.request_code}",
        message=(
            f"Hello {withdrawal.worker.full_name},\n\n"
            f"Withdrawal Request: {withdrawal.request_code}\n"
            f"Method: {withdrawal.method}\n"
            f"Amount: INR {withdrawal.amount}\n"
            f"Status: {withdrawal.status}\n"
            + (
                f"Payout Reference: {withdrawal.payout_reference_id}\n"
                if withdrawal.payout_reference_id
                else ""
            )
            + (
                f"Notes / Reason: {withdrawal.failure_reason}\n"
                if withdrawal.failure_reason
                else ""
            )
            + f"\nCheck your wallet ledger at {settings.FRONTEND_URL}/worker/withdrawal-history\n"
        ),
        recipient_email=withdrawal.worker.email,
        context=f"withdrawal:{withdrawal.request_code}",
    )
