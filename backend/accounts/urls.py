from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView
from .views import (
    AdminAuditLogListView,
    AdminSystemConfigView,
    AdminTestEmailView,
    AdminTestRazorpayView,
    AdminUserViewSet,
    AuthorityListView,
    ChangePasswordView,
    ForgotPasswordView,
    LoginView,
    ProfileView,
    RegisterView,
    ResetPasswordView,
)

router = DefaultRouter()
router.register("admin/users", AdminUserViewSet, basename="admin-users")

urlpatterns = [
    path("auth/register/", RegisterView.as_view(), name="auth-register"),
    path("auth/login/", LoginView.as_view(), name="auth-login"),
    path("auth/refresh/", TokenRefreshView.as_view(), name="auth-refresh"),
    path("auth/profile/", ProfileView.as_view(), name="auth-profile"),
    path("auth/change-password/", ChangePasswordView.as_view(), name="auth-change-password"),
    path("auth/forgot-password/", ForgotPasswordView.as_view(), name="auth-forgot-password"),
    path("auth/reset-password/", ResetPasswordView.as_view(), name="auth-reset-password"),
    path("authorities/", AuthorityListView.as_view(), name="authority-list"),
    path("admin/audit-logs/", AdminAuditLogListView.as_view(), name="admin-audit-logs"),
    path("admin/system-config/", AdminSystemConfigView.as_view(), name="admin-system-config"),
    path("admin/system-config/test-email/", AdminTestEmailView.as_view(), name="admin-system-config-test-email"),
    path("admin/system-config/test-razorpay/", AdminTestRazorpayView.as_view(), name="admin-system-config-test-razorpay"),
    path("", include(router.urls)),
]
