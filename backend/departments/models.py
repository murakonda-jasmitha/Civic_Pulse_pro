from decimal import Decimal
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils.text import slugify


class Department(models.Model):
    """Municipal department responsible for resolving civic issues and managing worker funds."""

    class DistributionPolicy(models.TextChoices):
        EQUAL = "EQUAL", "Equal Distribution"
        ADMIN_APPROVED = "ADMIN_APPROVED", "Administrator-Approved Allocation"

    name = models.CharField(max_length=120, unique=True)
    code = models.CharField(max_length=20, unique=True)
    description = models.TextField(blank=True)
    contact_email = models.EmailField(blank=True)
    contact_phone = models.CharField(max_length=20, blank=True)
    distribution_threshold = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal("100000.00"),
        validators=[MinValueValidator(Decimal("100.00"))],
    )
    distribution_policy = models.CharField(
        max_length=20,
        choices=DistributionPolicy.choices,
        default=DistributionPolicy.EQUAL,
    )
    auto_distribute_enabled = models.BooleanField(
        default=False,
        help_text="When True, auto-executes distribution on reaching threshold; otherwise creates a pending batch for Admin approval.",
    )
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return f"{self.name} ({self.code})"


class IssueCategory(models.Model):
    """Civic complaint category mapped to a responsible department and baseline risk factors."""

    name = models.CharField(max_length=120, unique=True)
    slug = models.SlugField(max_length=120, unique=True, blank=True)
    description = models.TextField(blank=True)
    department = models.ForeignKey(
        Department,
        on_delete=models.PROTECT,
        related_name="categories",
    )
    base_severity = models.PositiveSmallIntegerField(
        default=50,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    base_safety_risk = models.PositiveSmallIntegerField(
        default=45,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    keywords = models.TextField(
        blank=True,
        help_text="Comma-separated keywords used by the local classification fallback.",
    )
    icon_name = models.CharField(max_length=50, default="alert-circle")
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "Issue categories"

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name
