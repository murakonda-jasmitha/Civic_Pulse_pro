from decimal import Decimal
from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone
from config.validators import validate_uploaded_image


class SLAConfiguration(models.Model):
    """Configurable SLA resolution targets and duplicate matching radius per priority level."""

    class PriorityLevel(models.TextChoices):
        CRITICAL = "CRITICAL", "Critical"
        HIGH = "HIGH", "High"
        MEDIUM = "MEDIUM", "Medium"
        LOW = "LOW", "Low"

    priority_level = models.CharField(
        max_length=20,
        choices=PriorityLevel.choices,
        unique=True,
    )
    resolution_hours = models.PositiveIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(720)],
        help_text="Allowed resolution window in hours.",
    )
    warning_threshold_percent = models.PositiveSmallIntegerField(
        default=75,
        validators=[MinValueValidator(10), MaxValueValidator(99)],
    )
    duplicate_radius_meters = models.PositiveIntegerField(
        default=100,
        validators=[MinValueValidator(10), MaxValueValidator(5000)],
        help_text="Radius in meters for matching nearby duplicate complaints.",
    )
    auto_escalate = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="sla_updates",
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["resolution_hours"]
        verbose_name = "SLA Configuration"
        verbose_name_plural = "SLA Configurations"

    @classmethod
    def get_default_hours(cls, priority_level: str) -> int:
        defaults = {
            cls.PriorityLevel.CRITICAL: 24,
            cls.PriorityLevel.HIGH: 48,
            cls.PriorityLevel.MEDIUM: 120,
            cls.PriorityLevel.LOW: 168,
        }
        config = cls.objects.filter(priority_level=priority_level, is_active=True).first()
        return config.resolution_hours if config else defaults.get(priority_level, 120)

    @classmethod
    def get_duplicate_radius_meters(cls) -> int:
        config = cls.objects.filter(is_active=True).order_by("id").first()
        return config.duplicate_radius_meters if config else 100

    def __str__(self) -> str:
        return f"{self.priority_level}: {self.resolution_hours}h"


class Complaint(models.Model):
    """Core civic issue entity with explainable priority scoring, SLA tracking, and verification."""

    class Status(models.TextChoices):
        REPORTED = "REPORTED", "Reported"
        UNDER_REVIEW = "UNDER_REVIEW", "Under Review"
        ASSIGNED = "ASSIGNED", "Assigned"
        IN_PROGRESS = "IN_PROGRESS", "In Progress"
        RESOLVED_PENDING_CONFIRMATION = (
            "RESOLVED_PENDING_CONFIRMATION",
            "Resolved Pending Citizen Confirmation",
        )
        CLOSED = "CLOSED", "Closed"
        REOPENED = "REOPENED", "Reopened"

    class PriorityLevel(models.TextChoices):
        CRITICAL = "CRITICAL", "Critical"
        HIGH = "HIGH", "High"
        MEDIUM = "MEDIUM", "Medium"
        LOW = "LOW", "Low"

    class VerificationStatus(models.TextChoices):
        PENDING = "PENDING", "Pending"
        CONFIRMED = "CONFIRMED", "Confirmed"
        DISPUTED = "DISPUTED", "Disputed"

    class LocationType(models.TextChoices):
        RESIDENTIAL = "RESIDENTIAL", "Residential Area"
        MAIN_ROAD = "MAIN_ROAD", "Main Road / Arterial Junction"
        SCHOOL_HOSPITAL = "SCHOOL_HOSPITAL", "Near School / Hospital"
        COMMERCIAL = "COMMERCIAL", "Commercial / Market Zone"
        INDUSTRIAL = "INDUSTRIAL", "Industrial Zone"

    reference_id = models.CharField(max_length=24, unique=True, editable=False, db_index=True)
    title = models.CharField(max_length=200)
    description = models.TextField()

    citizen = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="submitted_complaints",
    )
    category = models.ForeignKey(
        "departments.IssueCategory",
        on_delete=models.PROTECT,
        related_name="complaints",
    )
    department = models.ForeignKey(
        "departments.Department",
        on_delete=models.PROTECT,
        related_name="complaints",
        null=True,
        blank=True,
    )
    assigned_authority = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_complaints",
    )

    latitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        validators=[MinValueValidator(Decimal("-90.0")), MaxValueValidator(Decimal("90.0"))],
    )
    longitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        validators=[MinValueValidator(Decimal("-180.0")), MaxValueValidator(Decimal("180.0"))],
    )
    address = models.CharField(max_length=300)
    ward = models.CharField(max_length=100, blank=True, db_index=True)
    location_type = models.CharField(
        max_length=30,
        choices=LocationType.choices,
        default=LocationType.RESIDENTIAL,
    )
    near_sensitive_zone = models.BooleanField(default=False)

    primary_image = models.ImageField(
        upload_to="complaints/",
        null=True,
        blank=True,
        validators=[validate_uploaded_image],
    )

    # Explainable Impact Priority Scoring
    priority_score = models.FloatField(default=0.0, db_index=True)
    priority_level = models.CharField(
        max_length=20,
        choices=PriorityLevel.choices,
        default=PriorityLevel.MEDIUM,
        db_index=True,
    )
    severity_score = models.FloatField(
        default=50.0,
        validators=[MinValueValidator(0.0), MaxValueValidator(100.0)],
    )
    safety_risk_score = models.FloatField(
        default=50.0,
        validators=[MinValueValidator(0.0), MaxValueValidator(100.0)],
    )
    exposure_score = models.FloatField(
        default=50.0,
        validators=[MinValueValidator(0.0), MaxValueValidator(100.0)],
    )
    community_score = models.FloatField(
        default=0.0,
        validators=[MinValueValidator(0.0), MaxValueValidator(100.0)],
    )
    age_score = models.FloatField(
        default=0.0,
        validators=[MinValueValidator(0.0), MaxValueValidator(100.0)],
    )
    priority_explanation = models.JSONField(default=dict, blank=True)

    # Administrator Priority Override
    is_priority_overridden = models.BooleanField(default=False)
    override_priority_level = models.CharField(
        max_length=20,
        choices=PriorityLevel.choices,
        blank=True,
    )
    override_reason = models.TextField(blank=True)
    overridden_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="priority_overrides",
    )
    overridden_at = models.DateTimeField(null=True, blank=True)

    # AI / Rule-Based Analysis Metadata
    ai_summary = models.TextField(blank=True)
    ai_analysis_source = models.CharField(max_length=40, default="RULE_ENGINE")
    ai_raw_recommendation = models.JSONField(default=dict, blank=True)

    # Duplicate Relationship (nullable FK, never auto-merged without validation)
    duplicate_of = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="linked_duplicates",
    )

    # Workflow & SLA
    status = models.CharField(
        max_length=40,
        choices=Status.choices,
        default=Status.REPORTED,
        db_index=True,
    )
    sla_deadline = models.DateTimeField(null=True, blank=True, db_index=True)
    is_overdue = models.BooleanField(default=False, db_index=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)

    # Resolution & Citizen Confirmation
    resolution_description = models.TextField(blank=True)
    resolution_image = models.ImageField(
        upload_to="resolutions/",
        null=True,
        blank=True,
        validators=[validate_uploaded_image],
    )
    citizen_verification_status = models.CharField(
        max_length=20,
        choices=VerificationStatus.choices,
        default=VerificationStatus.PENDING,
    )
    citizen_feedback = models.TextField(blank=True)
    authority_response = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-priority_score", "-created_at"]
        indexes = [
            models.Index(fields=["status", "priority_level"]),
            models.Index(fields=["department", "status"]),
            models.Index(fields=["citizen", "-created_at"]),
            models.Index(fields=["latitude", "longitude"]),
            models.Index(fields=["is_overdue", "status"]),
        ]

    @property
    def effective_priority_level(self) -> str:
        if self.is_priority_overridden and self.override_priority_level:
            return self.override_priority_level
        return self.priority_level

    @property
    def is_closed(self) -> bool:
        return self.status == self.Status.CLOSED

    @property
    def is_resolved_or_closed(self) -> bool:
        return self.status in (
            self.Status.RESOLVED_PENDING_CONFIRMATION,
            self.Status.CLOSED,
        )

    def compute_is_overdue(self) -> bool:
        if self.status in (self.Status.CLOSED, self.Status.RESOLVED_PENDING_CONFIRMATION):
            return False
        if not self.sla_deadline:
            return False
        return timezone.now() > self.sla_deadline

    def __str__(self) -> str:
        return f"{self.reference_id} - {self.title}"


class ComplaintImage(models.Model):
    """Supporting evidence images attached to complaint reports, verifications, or resolutions."""

    class ImageType(models.TextChoices):
        REPORT = "REPORT", "Report Evidence"
        VERIFICATION = "VERIFICATION", "Verification Evidence"
        RESOLUTION = "RESOLUTION", "Resolution Evidence"

    complaint = models.ForeignKey(
        Complaint,
        on_delete=models.CASCADE,
        related_name="images",
    )
    image = models.ImageField(
        upload_to="complaints/gallery/",
        validators=[validate_uploaded_image],
    )
    image_type = models.CharField(
        max_length=20,
        choices=ImageType.choices,
        default=ImageType.REPORT,
    )
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )
    caption = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


class ComplaintVerification(models.Model):
    """Community verification records preventing duplicate votes and self-verification."""

    class VerificationType(models.TextChoices):
        CONFIRMED = "CONFIRMED", "Confirm Issue Exists"
        WORSENED = "WORSENED", "Issue Has Worsened"
        NOT_EXISTS = "NOT_EXISTS", "Issue No Longer Exists"

    complaint = models.ForeignKey(
        Complaint,
        on_delete=models.CASCADE,
        related_name="verifications",
    )
    citizen = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="verifications",
    )
    verification_type = models.CharField(
        max_length=30,
        choices=VerificationType.choices,
    )
    comment = models.TextField(blank=True)
    evidence_image = models.ImageField(
        upload_to="verifications/",
        null=True,
        blank=True,
        validators=[validate_uploaded_image],
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["complaint", "citizen"],
                name="unique_citizen_complaint_verification",
            )
        ]

    def __str__(self) -> str:
        return f"{self.citizen_id} -> {self.complaint.reference_id} ({self.verification_type})"


class ComplaintHistory(models.Model):
    """Immutable audit log of all complaint lifecycle transitions and administrative actions."""

    complaint = models.ForeignKey(
        Complaint,
        on_delete=models.CASCADE,
        related_name="history",
    )
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )
    previous_status = models.CharField(max_length=40, blank=True)
    new_status = models.CharField(max_length=40)
    action_type = models.CharField(max_length=40, default="STATUS_CHANGE")
    note = models.TextField(blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "Complaint histories"

    def __str__(self) -> str:
        return f"{self.complaint.reference_id}: {self.action_type} -> {self.new_status}"


class EscalationRecord(models.Model):
    """SLA breach escalation stages, deduplicated per complaint and stage."""

    complaint = models.ForeignKey(
        Complaint,
        on_delete=models.CASCADE,
        related_name="escalations",
    )
    stage = models.PositiveSmallIntegerField(default=1)
    reason = models.TextField()
    escalated_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="escalated_issues",
    )
    resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["complaint", "stage"],
                name="unique_complaint_escalation_stage",
            )
        ]

    def __str__(self) -> str:
        return f"Escalation Stage {self.stage} - {self.complaint.reference_id}"
