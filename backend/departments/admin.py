from django.contrib import admin
from .models import Department, IssueCategory


@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "contact_email", "is_active")
    list_filter = ("is_active",)


@admin.register(IssueCategory)
class IssueCategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "department", "base_severity", "base_safety_risk", "is_active")
    list_filter = ("department", "is_active")
