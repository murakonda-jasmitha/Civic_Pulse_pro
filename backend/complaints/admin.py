from django.contrib import admin
from .models import (
    Complaint,
    ComplaintHistory,
    ComplaintImage,
    ComplaintVerification,
    EscalationRecord,
    SLAConfiguration,
)


@admin.register(SLAConfiguration)
class SLAConfigurationAdmin(admin.ModelAdmin):
    list_display = (
        "priority_level",
        "resolution_hours",
        "duplicate_radius_meters",
        "auto_escalate",
        "is_active",
    )


@admin.register(Complaint)
class ComplaintAdmin(admin.ModelAdmin):
    list_display = (
        "reference_id",
        "title",
        "category",
        "department",
        "priority_level",
        "priority_score",
        "status",
        "is_overdue",
        "created_at",
    )
    list_filter = ("status", "priority_level", "department", "is_overdue")
    search_fields = ("reference_id", "title", "address", "ward")


admin.site.register(ComplaintImage)
admin.site.register(ComplaintVerification)
admin.site.register(ComplaintHistory)
admin.site.register(EscalationRecord)
