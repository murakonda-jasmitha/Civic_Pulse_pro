from rest_framework import serializers
from .models import Department, IssueCategory


class DepartmentSerializer(serializers.ModelSerializer):
    categories_count = serializers.IntegerField(source="categories.count", read_only=True)
    authorities_count = serializers.IntegerField(source="authorities.count", read_only=True)
    workers_count = serializers.IntegerField(read_only=True, default=0)
    active_workers_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Department
        fields = [
            "id",
            "name",
            "code",
            "description",
            "contact_email",
            "contact_phone",
            "is_active",
            "categories_count",
            "authorities_count",
            "workers_count",
            "active_workers_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class IssueCategorySerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True)
    department_code = serializers.CharField(source="department.code", read_only=True)

    class Meta:
        model = IssueCategory
        fields = [
            "id",
            "name",
            "slug",
            "description",
            "department",
            "department_name",
            "department_code",
            "base_severity",
            "base_safety_risk",
            "keywords",
            "icon_name",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "slug", "created_at", "updated_at"]
