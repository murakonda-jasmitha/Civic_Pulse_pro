from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import AdminAuditLog, CustomUser


@admin.register(CustomUser)
class CustomUserAdmin(UserAdmin):
    list_display = ("username", "email", "role", "department", "ward", "is_active")
    list_filter = ("role", "is_active", "department")
    fieldsets = UserAdmin.fieldsets + (
        ("CivicPulse Profile", {"fields": ("role", "phone", "ward", "address", "department", "designation", "avatar")}),
    )


@admin.register(AdminAuditLog)
class AdminAuditLogAdmin(admin.ModelAdmin):
    list_display = ("action", "actor", "target_type", "target_id", "created_at")
    list_filter = ("action", "target_type")
