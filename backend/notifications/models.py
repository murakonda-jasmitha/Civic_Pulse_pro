from django.conf import settings
from django.db import models


class Notification(models.Model):
    """Persistent in-app notification for citizens, authorities, and administrators."""

    class NotificationType(models.TextChoices):
        STATUS_UPDATE = "STATUS_UPDATE", "Status Update"
        ASSIGNMENT = "ASSIGNMENT", "Complaint Assigned"
        SLA_WARNING = "SLA_WARNING", "SLA Warning"
        SLA_ESCALATION = "SLA_ESCALATION", "SLA Escalation"
        RESOLUTION_PENDING = "RESOLUTION_PENDING", "Resolution Pending Confirmation"
        RESOLUTION_DISPUTED = "RESOLUTION_DISPUTED", "Resolution Disputed"
        COMMUNITY_VERIFICATION = "COMMUNITY_VERIFICATION", "Community Verification"
        WALLET_CREDITED = "WALLET_CREDITED", "Worker Wallet Credited"
        DISTRIBUTION_BATCH = "DISTRIBUTION_BATCH", "Department Fund Distributed"
        WITHDRAWAL_SUBMITTED = "WITHDRAWAL_SUBMITTED", "Withdrawal Requested"
        WITHDRAWAL_COMPLETED = "WITHDRAWAL_COMPLETED", "Withdrawal Successful"
        WITHDRAWAL_FAILED = "WITHDRAWAL_FAILED", "Withdrawal Failed / Refunded"
        ACCOUNT_CREATED = "ACCOUNT_CREATED", "Worker Account Created"
        ACCOUNT_ACTIVATED = "ACCOUNT_ACTIVATED", "Worker Account Activated"
        SYSTEM = "SYSTEM", "System Notice"

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    complaint = models.ForeignKey(
        "complaints.Complaint",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    notification_type = models.CharField(
        max_length=40,
        choices=NotificationType.choices,
        default=NotificationType.SYSTEM,
    )
    title = models.CharField(max_length=200)
    message = models.TextField()
    is_read = models.BooleanField(default=False, db_index=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["recipient", "is_read", "-created_at"]),
        ]

    def __str__(self) -> str:
        return f"Notification({self.recipient_id}): {self.title}"
