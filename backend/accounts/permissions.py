from rest_framework.permissions import BasePermission
from .models import CustomUser


class IsCitizen(BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == CustomUser.Role.CITIZEN
        )


class IsAuthority(BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == CustomUser.Role.AUTHORITY
        )


class IsSuperAdmin(BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and (request.user.role == CustomUser.Role.ADMIN or request.user.is_superuser)
        )


class IsAuthorityOrAdmin(BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and (
                request.user.role in (CustomUser.Role.AUTHORITY, CustomUser.Role.ADMIN)
                or request.user.is_superuser
            )
        )


class IsWorker(BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == CustomUser.Role.WORKER
        )
