from django.contrib.auth.models import AbstractUser
from django.db import models


class CustomUser(AbstractUser):
    """Role-aware CivicPulse user supporting Citizen, Municipal Authority, and Super Admin."""

    class Role(models.TextChoices):
        CITIZEN = "CITIZEN", "Citizen"
        AUTHORITY = "AUTHORITY", "Municipal Authority"
        WORKER = "WORKER", "Department Worker"
        ADMIN = "ADMIN", "Super Administrator"

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.CITIZEN,
        db_index=True,
    )
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=20, blank=True)
    ward = models.CharField(max_length=100, blank=True, db_index=True)
    address = models.TextField(blank=True)
    department = models.ForeignKey(
        "departments.Department",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="authorities",
    )
    designation = models.CharField(max_length=120, blank=True)
    avatar = models.ImageField(upload_to="avatars/", null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["role", "is_active"]),
            models.Index(fields=["department", "role"]),
        ]

    @property
    def full_name(self) -> str:
        name = f"{self.first_name} {self.last_name}".strip()
        return name or self.username

    @property
    def is_citizen(self) -> bool:
        return self.role == self.Role.CITIZEN

    @property
    def is_authority(self) -> bool:
        return self.role == self.Role.AUTHORITY

    @property
    def is_worker(self) -> bool:
        return self.role == self.Role.WORKER

    @property
    def is_admin_role(self) -> bool:
        return self.role == self.Role.ADMIN or self.is_superuser

    def __str__(self) -> str:
        return f"{self.username} ({self.role})"


class AdminAuditLog(models.Model):
    """Audit trail for sensitive administrative and governance actions."""

    actor = models.ForeignKey(
        CustomUser,
        on_delete=models.SET_NULL,
        null=True,
        related_name="audit_logs",
    )
    action = models.CharField(max_length=100, db_index=True)
    target_type = models.CharField(max_length=60)
    target_id = models.CharField(max_length=60)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.action} on {self.target_type}:{self.target_id}"
