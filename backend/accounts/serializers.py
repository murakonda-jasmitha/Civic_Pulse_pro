from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework_simplejwt.tokens import RefreshToken
from .models import AdminAuditLog, CustomUser


class UserBriefSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True)

    class Meta:
        model = CustomUser
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "role",
            "phone",
            "ward",
            "address",
            "department",
            "department_name",
            "designation",
            "avatar",
            "is_active",
            "created_at",
        ]
        read_only_fields = ["id", "role", "department", "is_active", "created_at"]


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True)

    class Meta:
        model = CustomUser
        fields = [
            "username",
            "email",
            "password",
            "confirm_password",
            "first_name",
            "last_name",
            "phone",
            "ward",
            "address",
        ]

    def validate_password(self, value):
        validate_password(value)
        return value

    def validate(self, attrs):
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        return attrs

    def create(self, validated_data):
        validated_data.pop("confirm_password")
        password = validated_data.pop("password")
        # Public registration strictly creates CITIZEN accounts
        user = CustomUser(**validated_data, role=CustomUser.Role.CITIZEN)
        user.set_password(password)
        user.save()
        return user


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(required=False, allow_blank=False)
    username = serializers.CharField(required=False, allow_blank=False)
    email = serializers.EmailField(required=False, allow_blank=False)
    password = serializers.CharField(write_only=True)
    expected_role = serializers.ChoiceField(
        choices=CustomUser.Role.choices,
        required=False,
        allow_blank=True,
    )

    def validate(self, attrs):
        identifier = (
            attrs.get("identifier")
            or attrs.get("username")
            or attrs.get("email")
            or ""
        ).strip()
        password = attrs.get("password")
        expected_role = (attrs.get("expected_role") or "").strip()

        if not identifier:
            raise serializers.ValidationError({"identifier": "Username, Worker ID, or email is required."})

        user_obj = CustomUser.objects.filter(email__iexact=identifier).first()
        if not user_obj:
            from finance.models import Worker

            worker_obj = (
                Worker.objects.select_related("user")
                .filter(worker_code__iexact=identifier)
                .first()
            )
            if worker_obj:
                user_obj = worker_obj.user

        username_to_auth = user_obj.username if user_obj else identifier

        user = authenticate(username=username_to_auth, password=password)
        if not user:
            raise serializers.ValidationError({"detail": "Invalid credentials. Please check your ID/email and password."})
        if not user.is_active:
            raise serializers.ValidationError({"detail": "This account has been deactivated."})
        if expected_role and user.role != expected_role:
            raise serializers.ValidationError(
                {"detail": f"Access denied. This portal is restricted to {expected_role} accounts."}
            )

        refresh = RefreshToken.for_user(user)
        return {
            "access": str(refresh.access_token),
            "refresh": str(refresh),
            "user": UserBriefSerializer(user).data,
        }


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True)

    def validate_new_password(self, value):
        validate_password(value)
        return value

    def validate(self, attrs):
        user = self.context["request"].user
        if not user.check_password(attrs["current_password"]):
            raise serializers.ValidationError({"current_password": "Current password is incorrect."})
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "New passwords do not match."})
        return attrs


class ForgotPasswordSerializer(serializers.Serializer):
    identifier = serializers.CharField()


class ResetPasswordSerializer(serializers.Serializer):
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True)

    def validate_new_password(self, value):
        validate_password(value)
        return value

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        return attrs


class UserProfileUpdateSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True)

    class Meta:
        model = CustomUser
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "role",
            "phone",
            "ward",
            "address",
            "department",
            "department_name",
            "designation",
            "avatar",
            "created_at",
        ]
        read_only_fields = ["id", "username", "role", "department", "created_at"]


class AdminUserManageSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True)
    password = serializers.CharField(write_only=True, required=False, min_length=8)

    class Meta:
        model = CustomUser
        fields = [
            "id",
            "username",
            "email",
            "password",
            "first_name",
            "last_name",
            "full_name",
            "role",
            "phone",
            "ward",
            "address",
            "department",
            "department_name",
            "designation",
            "is_active",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def validate(self, attrs):
        role = attrs.get("role", getattr(self.instance, "role", CustomUser.Role.CITIZEN))
        dept = attrs.get("department", getattr(self.instance, "department", None))
        if role == CustomUser.Role.AUTHORITY and not dept:
            raise serializers.ValidationError(
                {"department": "Municipal Authority users must be assigned to a department."}
            )
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password", None)
        if not password:
            raise serializers.ValidationError({"password": "Password is required when creating a user."})
        validate_password(password)
        user = CustomUser(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if password:
            validate_password(password)
            instance.set_password(password)
        instance.save()
        return instance


class AdminAuditLogSerializer(serializers.ModelSerializer):
    actor_username = serializers.CharField(source="actor.username", read_only=True)

    class Meta:
        model = AdminAuditLog
        fields = ["id", "actor", "actor_username", "action", "target_type", "target_id", "details", "created_at"]
