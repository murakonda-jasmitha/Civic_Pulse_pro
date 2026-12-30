from django.conf import settings
from django.core import signing
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import generics, status, viewsets
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from .email_utils import send_password_reset_email, send_registration_welcome_email
from .env_config_service import (
    build_system_config_snapshot,
    run_razorpay_test_connection_check,
    run_smtp_test,
    update_system_config,
)
from .models import AdminAuditLog, CustomUser
from .permissions import IsAuthorityOrAdmin, IsSuperAdmin
from .serializers import (
    AdminAuditLogSerializer,
    AdminUserManageSerializer,
    ChangePasswordSerializer,
    ForgotPasswordSerializer,
    LoginSerializer,
    RegisterSerializer,
    ResetPasswordSerializer,
    UserBriefSerializer,
    UserProfileUpdateSerializer,
)

PASSWORD_RESET_SALT = "civicpulse-password-reset-v1"


class RegisterView(generics.CreateAPIView):
    """Public citizen registration returning JWT tokens and user details."""

    permission_classes = [AllowAny]
    serializer_class = RegisterSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        send_registration_welcome_email(user)
        refresh = RefreshToken.for_user(user)
        return Response(
            {
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "user": UserBriefSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    """Authenticate via username or email and return JWT access/refresh pair."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.validated_data, status=status.HTTP_200_OK)


class ProfileView(generics.RetrieveUpdateAPIView):
    """Retrieve or update the authenticated user's profile."""

    permission_classes = [IsAuthenticated]
    serializer_class = UserProfileUpdateSerializer

    def get_object(self):
        return self.request.user


class ChangePasswordView(APIView):
    """Allow any authenticated user (including workers) to securely change their password."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = request.user
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        return Response({"detail": "Password changed successfully."})


class ForgotPasswordView(APIView):
    """Generate a time-limited signed password-reset token by email, username, or Worker ID."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ident = serializer.validated_data["identifier"].strip()

        user = (
            CustomUser.objects.filter(email__iexact=ident).first()
            or CustomUser.objects.filter(username__iexact=ident).first()
        )
        if not user:
            from finance.models import Worker

            wrk = Worker.objects.select_related("user").filter(worker_code__iexact=ident).first()
            if wrk:
                user = wrk.user

        if not user or not user.is_active:
            return Response(
                {"detail": "If an active account matches that identifier, reset instructions have been issued."}
            )

        signer = signing.TimestampSigner(salt=PASSWORD_RESET_SALT)
        token = signer.sign(str(user.id))
        email_sent = send_password_reset_email(user, token)
        payload = {
            "detail": (
                "Password reset instructions have been sent to your registered email address."
                if email_sent and not settings.SANDBOX_RETURN_RESET_TOKEN
                else "Password reset token generated. Check your email or use the setup link."
            ),
            "email_sent": email_sent,
            "expires_in_minutes": 60,
        }
        if settings.SANDBOX_RETURN_RESET_TOKEN:
            payload["reset_token"] = token
        return Response(payload)


class ResetPasswordView(APIView):
    """Verify signed password reset/setup token and update the user's password hash."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        signer = signing.TimestampSigner(salt=PASSWORD_RESET_SALT)
        try:
            user_id = signer.unsign(serializer.validated_data["token"], max_age=3600)
        except signing.SignatureExpired:
            return Response(
                {"detail": "Reset token has expired. Request a new one."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except signing.BadSignature:
            return Response(
                {"detail": "Invalid password reset token."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = CustomUser.objects.filter(id=int(user_id), is_active=True).first()
        if not user:
            return Response({"detail": "Account not found or inactive."}, status=status.HTTP_404_NOT_FOUND)

        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        return Response({"detail": "Password has been reset successfully. You may now sign in."})


class AuthorityListView(generics.ListAPIView):
    """List active municipal authority accounts (filterable by department) for assignment."""

    permission_classes = [IsAuthorityOrAdmin]
    serializer_class = UserBriefSerializer
    pagination_class = None

    def get_queryset(self):
        qs = CustomUser.objects.filter(
            role=CustomUser.Role.AUTHORITY,
            is_active=True,
        ).select_related("department")
        dept_id = self.request.query_params.get("department")
        if dept_id:
            qs = qs.filter(department_id=dept_id)
        return qs.order_by("first_name", "username")


class AdminUserViewSet(viewsets.ModelViewSet):
    """Super Administrator management of citizens, municipal authorities, and admins."""

    permission_classes = [IsSuperAdmin]
    serializer_class = AdminUserManageSerializer
    filterset_fields = ["role", "is_active", "department"]
    search_fields = ["username", "email", "first_name", "last_name", "ward"]

    def get_queryset(self):
        return CustomUser.objects.select_related("department").order_by("-created_at")

    def perform_create(self, serializer):
        user = serializer.save()
        AdminAuditLog.objects.create(
            actor=self.request.user,
            action="USER_CREATED",
            target_type="CustomUser",
            target_id=str(user.id),
            details={"username": user.username, "role": user.role},
        )

    def perform_update(self, serializer):
        user = serializer.save()
        AdminAuditLog.objects.create(
            actor=self.request.user,
            action="USER_UPDATED",
            target_type="CustomUser",
            target_id=str(user.id),
            details={"username": user.username, "role": user.role, "is_active": user.is_active},
        )


class AdminAuditLogListView(generics.ListAPIView):
    """Read-only list of administrative audit events."""

    permission_classes = [IsSuperAdmin]
    serializer_class = AdminAuditLogSerializer
    queryset = AdminAuditLog.objects.select_related("actor").all()


class AdminSystemConfigView(APIView):
    """Admin-only System Configuration / Environment Settings inspection and safe update endpoint."""

    permission_classes = [IsSuperAdmin]

    def get(self, request):
        return Response(build_system_config_snapshot())

    def put(self, request):
        return self._save(request)

    def patch(self, request):
        return self._save(request)

    def _save(self, request):
        try:
            res = update_system_config(payload=request.data or {}, admin_user=request.user)
        except (DjangoValidationError, ValueError) as exc:
            msg = exc.messages[0] if hasattr(exc, "messages") and exc.messages else str(exc)
            return Response({"detail": msg}, status=status.HTTP_400_BAD_REQUEST)
        return Response(res)


class AdminTestEmailView(APIView):
    """Admin-only SMTP delivery test without exposing SMTP credentials."""

    permission_classes = [IsSuperAdmin]

    def post(self, request):
        recipient = (request.data.get("recipient_email") or request.user.email or "").strip()
        if not recipient:
            return Response({"detail": "recipient_email is required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            res = run_smtp_test(recipient)
        except Exception as exc:
            return Response(
                {"detail": f"SMTP test failed: {exc}"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(res)


class AdminTestRazorpayView(APIView):
    """Admin-only safe Razorpay Test Mode connection check (read-only orders ping)."""

    permission_classes = [IsSuperAdmin]

    def post(self, request):
        try:
            res = run_razorpay_test_connection_check()
        except Exception as exc:
            return Response(
                {"detail": f"Razorpay test connection check failed: {exc}"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(res)
