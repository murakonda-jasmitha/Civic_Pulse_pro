from django.db.models import Count, Q
from rest_framework import viewsets
from rest_framework.permissions import AllowAny
from accounts.models import AdminAuditLog
from accounts.permissions import IsSuperAdmin
from .models import Department, IssueCategory
from .serializers import DepartmentSerializer, IssueCategorySerializer


class DepartmentViewSet(viewsets.ModelViewSet):
    """Public/authenticated read of departments; Super Admin write access."""

    serializer_class = DepartmentSerializer
    pagination_class = None
    filterset_fields = ["is_active"]
    search_fields = ["name", "code"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsSuperAdmin()]

    def get_queryset(self):
        qs = Department.objects.annotate(
            workers_count=Count("workers", distinct=True),
            active_workers_count=Count(
                "workers",
                filter=Q(workers__is_active=True, workers__employment_status="ACTIVE"),
                distinct=True,
            ),
        )
        if not (self.request.user.is_authenticated and self.request.user.is_admin_role):
            qs = qs.filter(is_active=True)
        return qs

    def perform_create(self, serializer):
        dept = serializer.save()
        AdminAuditLog.objects.create(
            actor=self.request.user,
            action="DEPARTMENT_CREATED",
            target_type="Department",
            target_id=str(dept.id),
            details={"name": dept.name, "code": dept.code},
        )

    def perform_update(self, serializer):
        dept = serializer.save()
        AdminAuditLog.objects.create(
            actor=self.request.user,
            action="DEPARTMENT_UPDATED",
            target_type="Department",
            target_id=str(dept.id),
            details={"name": dept.name, "is_active": dept.is_active},
        )


class IssueCategoryViewSet(viewsets.ModelViewSet):
    """Public/authenticated read of issue categories; Super Admin write access."""

    serializer_class = IssueCategorySerializer
    pagination_class = None
    filterset_fields = ["department", "is_active"]
    search_fields = ["name", "keywords"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsSuperAdmin()]

    def get_queryset(self):
        qs = IssueCategory.objects.select_related("department").all()
        if not (self.request.user.is_authenticated and self.request.user.is_admin_role):
            qs = qs.filter(is_active=True)
        return qs

    def perform_create(self, serializer):
        cat = serializer.save()
        AdminAuditLog.objects.create(
            actor=self.request.user,
            action="CATEGORY_CREATED",
            target_type="IssueCategory",
            target_id=str(cat.id),
            details={"name": cat.name, "department": cat.department.name},
        )

    def perform_update(self, serializer):
        cat = serializer.save()
        AdminAuditLog.objects.create(
            actor=self.request.user,
            action="CATEGORY_UPDATED",
            target_type="IssueCategory",
            target_id=str(cat.id),
            details={"name": cat.name, "is_active": cat.is_active},
        )
