import uuid
from decimal import Decimal
from django.core import signing
from django.db import transaction
from django.utils.text import slugify
from rest_framework import serializers
from accounts.email_utils import send_worker_activation_email
from accounts.models import CustomUser
from departments.models import Department
from notifications.models import Notification
from finance.models import (
    DepartmentAccount,
    DepartmentAccountTransaction,
    DistributionBatch,
    DistributionDetail,
    Donation,
    WalletTransaction,
    WithdrawalRequest,
    Worker,
    WorkerBankAccount,
    WorkerWallet,
)
from finance.utils.crypto import (
    mask_account_number,
    validate_bank_account_number,
    validate_ifsc_code,
    validate_upi_id,
)


class WorkerBankAccountSerializer(serializers.ModelSerializer):
    account_number = serializers.CharField(
        write_only=True, required=False, allow_blank=True
    )
    masked_account_number = serializers.CharField(read_only=True)

    class Meta:
        model = WorkerBankAccount
        fields = [
            "id",
            "account_holder_name",
            "account_number",
            "masked_account_number",
            "account_number_last4",
            "ifsc_code",
            "bank_name",
            "upi_id",
            "is_primary",
            "is_verified",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "masked_account_number",
            "account_number_last4",
            "is_verified",
            "created_at",
        ]

    def validate_account_number(self, value):
        if value:
            return validate_bank_account_number(value)
        return value

    def validate_ifsc_code(self, value):
        if value:
            return validate_ifsc_code(value)
        return value

    def validate_upi_id(self, value):
        return validate_upi_id(value)

    def validate(self, attrs):
        acc = attrs.get("account_number")
        upi = attrs.get("upi_id")
        if not self.instance and not acc and not upi:
            raise serializers.ValidationError(
                "Provide either a bank account number (with IFSC) or a UPI ID."
            )
        if acc and not attrs.get("ifsc_code"):
            raise serializers.ValidationError(
                {"ifsc_code": "IFSC code is required for a bank account."}
            )
        return attrs

    def create(self, validated_data):
        plain_acc = validated_data.pop("account_number", "")
        worker = self.context["worker"]
        if validated_data.get("is_primary", True):
            WorkerBankAccount.objects.filter(worker=worker, is_primary=True).update(
                is_primary=False
            )
        instance = WorkerBankAccount(worker=worker, **validated_data)
        if plain_acc:
            instance.set_account_number(plain_acc)
        instance.save()
        return instance


class WorkerSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True)
    department_code = serializers.CharField(source="department.code", read_only=True)
    username = serializers.CharField(source="user.username", read_only=True)
    wallet_balance = serializers.DecimalField(
        source="wallet.available_balance",
        max_digits=14,
        decimal_places=2,
        read_only=True,
    )
    bank_accounts = WorkerBankAccountSerializer(many=True, read_only=True)

    # Optional write fields when registering/updating individual worker
    password = serializers.CharField(write_only=True, required=False, min_length=8)
    bank_account_holder_name = serializers.CharField(
        write_only=True, required=False, allow_blank=True
    )
    bank_account_number = serializers.CharField(
        write_only=True, required=False, allow_blank=True
    )
    ifsc_code = serializers.CharField(
        write_only=True, required=False, allow_blank=True
    )
    bank_name = serializers.CharField(
        write_only=True, required=False, allow_blank=True
    )
    account_setup_token = serializers.SerializerMethodField()

    class Meta:
        model = Worker
        fields = [
            "id",
            "worker_code",
            "username",
            "department",
            "department_name",
            "department_code",
            "full_name",
            "mobile_number",
            "email",
            "designation",
            "address",
            "joining_date",
            "employment_status",
            "is_active",
            "upi_id",
            "wallet_balance",
            "bank_accounts",
            "password",
            "bank_account_holder_name",
            "bank_account_number",
            "ifsc_code",
            "bank_name",
            "account_setup_token",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "worker_code", "account_setup_token", "created_at", "updated_at"]

    def get_account_setup_token(self, obj):
        return getattr(obj, "_setup_token", None)

    def validate_upi_id(self, value):
        return validate_upi_id(value)

    def validate(self, attrs):
        bank_acc = attrs.get("bank_account_number")
        ifsc = attrs.get("ifsc_code")
        if bank_acc:
            validate_bank_account_number(bank_acc)
            attrs["ifsc_code"] = validate_ifsc_code(ifsc or "")
        mobile = attrs.get("mobile_number")
        if mobile:
            qs = Worker.objects.filter(mobile_number=mobile.strip())
            if self.instance:
                qs = qs.exclude(id=self.instance.id)
            if qs.exists():
                raise serializers.ValidationError({"mobile_number": "Mobile number is already registered to another worker."})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        password = validated_data.pop("password", None) or "Worker@2026"
        holder_name = validated_data.pop("bank_account_holder_name", "").strip()
        bank_acc = validated_data.pop("bank_account_number", "").strip()
        ifsc = validated_data.pop("ifsc_code", "").strip()
        bank_name = validated_data.pop("bank_name", "").strip()

        dept: Department = validated_data["department"]
        email = validated_data["email"].strip().lower()
        full_name = validated_data["full_name"].strip()

        if CustomUser.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError({"email": "Email is already registered."})

        base_username = slugify(email.split("@")[0]).replace("-", "_") or "worker"
        username = base_username
        while CustomUser.objects.filter(username=username).exists():
            username = f"{base_username}_{uuid.uuid4().hex[:4]}"

        parts = full_name.split(" ", 1)
        user = CustomUser(
            username=username,
            email=email,
            first_name=parts[0],
            last_name=parts[1] if len(parts) > 1 else "",
            phone=validated_data.get("mobile_number", ""),
            department=dept,
            designation=validated_data.get("designation", ""),
            address=validated_data.get("address", ""),
            role=CustomUser.Role.WORKER,
            is_active=validated_data.get("is_active", True),
        )
        user.set_password(password)
        user.save()

        worker_code = f"WRK-{dept.code[:6].upper()}-{uuid.uuid4().hex[:6].upper()}"
        while Worker.objects.filter(worker_code=worker_code).exists():
            worker_code = f"WRK-{dept.code[:6].upper()}-{uuid.uuid4().hex[:6].upper()}"

        worker = Worker.objects.create(
            worker_code=worker_code,
            user=user,
            **validated_data,
        )

        if bank_acc:
            bank_obj = WorkerBankAccount(
                worker=worker,
                account_holder_name=holder_name or full_name,
                ifsc_code=ifsc,
                bank_name=bank_name or "Registered Bank",
                upi_id=worker.upi_id,
                is_primary=True,
            )
            bank_obj.set_account_number(bank_acc)
            bank_obj.save()

        Notification.objects.create(
            recipient=user,
            notification_type=Notification.NotificationType.ACCOUNT_CREATED,
            title=f"Worker Account Created: {worker.worker_code}",
            message=f"Welcome to {dept.name}. Use Worker ID {worker.worker_code} or email {email} to sign in.",
        )
        signer = signing.TimestampSigner(salt="civicpulse-password-reset-v1")
        token = signer.sign(str(user.id))
        send_worker_activation_email(worker, token)
        from django.conf import settings as dj_settings
        worker._setup_token = token if dj_settings.SANDBOX_RETURN_RESET_TOKEN else None
        return worker

    @transaction.atomic
    def update(self, instance, validated_data):
        validated_data.pop("password", None)
        holder_name = validated_data.pop("bank_account_holder_name", "").strip()
        bank_acc = validated_data.pop("bank_account_number", "").strip()
        ifsc = validated_data.pop("ifsc_code", "").strip()
        bank_name = validated_data.pop("bank_name", "").strip()

        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()

        # Keep linked CustomUser aligned
        user = instance.user
        user.department = instance.department
        user.designation = instance.designation
        user.phone = instance.mobile_number
        user.is_active = instance.is_active
        user.save(update_fields=["department", "designation", "phone", "is_active"])

        if bank_acc:
            WorkerBankAccount.objects.filter(worker=instance, is_primary=True).update(
                is_primary=False
            )
            bank_obj = WorkerBankAccount(
                worker=instance,
                account_holder_name=holder_name or instance.full_name,
                ifsc_code=ifsc,
                bank_name=bank_name or "Registered Bank",
                upi_id=instance.upi_id,
                is_primary=True,
            )
            bank_obj.set_account_number(bank_acc)
            bank_obj.save()

        return instance


class WorkerSelfProfileUpdateSerializer(serializers.ModelSerializer):
    """Permitted personal fields a Worker can update without altering protected org/bank fields."""

    class Meta:
        model = Worker
        fields = ["full_name", "mobile_number", "address", "upi_id"]

    def validate_upi_id(self, value):
        return validate_upi_id(value)

    def validate_mobile_number(self, value):
        clean = (value or "").strip()
        if Worker.objects.filter(mobile_number=clean).exclude(id=self.instance.id).exists():
            raise serializers.ValidationError("Mobile number is already in use.")
        return clean

    @transaction.atomic
    def update(self, instance, validated_data):
        for k, v in validated_data.items():
            setattr(instance, k, v)
        instance.save()

        parts = instance.full_name.strip().split(" ", 1)
        user = instance.user
        user.first_name = parts[0]
        user.last_name = parts[1] if len(parts) > 1 else ""
        user.phone = instance.mobile_number
        user.address = instance.address
        user.save(update_fields=["first_name", "last_name", "phone", "address"])
        return instance


class DepartmentAccountTransactionSerializer(serializers.ModelSerializer):
    class Meta:
        model = DepartmentAccountTransaction
        fields = [
            "id",
            "transaction_type",
            "amount",
            "balance_after",
            "reference_id",
            "description",
            "metadata",
            "created_at",
        ]


class DepartmentFundSerializer(serializers.ModelSerializer):
    total_donations_collected = serializers.DecimalField(
        source="financial_account.total_donations_collected",
        max_digits=14,
        decimal_places=2,
        read_only=True,
    )
    available_balance = serializers.DecimalField(
        source="financial_account.available_balance",
        max_digits=14,
        decimal_places=2,
        read_only=True,
    )
    total_distributed = serializers.DecimalField(
        source="financial_account.total_distributed",
        max_digits=14,
        decimal_places=2,
        read_only=True,
    )
    assigned_workers_count = serializers.IntegerField(read_only=True)
    active_workers_count = serializers.IntegerField(read_only=True)
    threshold_progress_percent = serializers.SerializerMethodField()
    distribution_status = serializers.SerializerMethodField()
    estimated_per_worker = serializers.SerializerMethodField()

    class Meta:
        model = Department
        fields = [
            "id",
            "name",
            "code",
            "description",
            "contact_email",
            "is_active",
            "distribution_threshold",
            "distribution_policy",
            "auto_distribute_enabled",
            "total_donations_collected",
            "available_balance",
            "total_distributed",
            "assigned_workers_count",
            "active_workers_count",
            "threshold_progress_percent",
            "distribution_status",
            "estimated_per_worker",
        ]

    def get_threshold_progress_percent(self, obj):
        acc = getattr(obj, "financial_account", None)
        if not acc or not obj.distribution_threshold:
            return 0.0
        pct = float((acc.available_balance / obj.distribution_threshold) * Decimal("100"))
        return round(min(100.0, pct), 1)

    def get_distribution_status(self, obj):
        acc = getattr(obj, "financial_account", None)
        active_workers = getattr(obj, "active_workers_count", 0) or 0
        if not acc or acc.available_balance < obj.distribution_threshold:
            return "BELOW_THRESHOLD"
        if active_workers <= 0:
            return "NO_ELIGIBLE_WORKERS"
        return "READY_FOR_DISTRIBUTION"

    def get_estimated_per_worker(self, obj):
        acc = getattr(obj, "financial_account", None)
        active_workers = getattr(obj, "active_workers_count", 0) or 0
        if not acc or active_workers <= 0 or acc.available_balance < obj.distribution_threshold:
            return "0.00"
        pool = min(acc.available_balance, obj.distribution_threshold)
        return str((pool / Decimal(active_workers)).quantize(Decimal("0.01")))


class DepartmentThresholdUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = [
            "distribution_threshold",
            "distribution_policy",
            "auto_distribute_enabled",
        ]


class DonationSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True)
    department_code = serializers.CharField(source="department.code", read_only=True)

    class Meta:
        model = Donation
        fields = [
            "id",
            "transaction_id",
            "department",
            "department_name",
            "department_code",
            "donor_name",
            "donor_email",
            "donor_phone",
            "amount",
            "currency",
            "gateway_provider",
            "gateway_order_id",
            "gateway_payment_id",
            "status",
            "credited_to_department",
            "receipt_number",
            "note",
            "verified_at",
            "created_at",
        ]


class DonationInitiateSerializer(serializers.Serializer):
    department = serializers.PrimaryKeyRelatedField(queryset=Department.objects.filter(is_active=True))
    donor_name = serializers.CharField(max_length=150)
    donor_email = serializers.EmailField()
    donor_phone = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    amount = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        min_value=Decimal("1.00"),
    )
    note = serializers.CharField(required=False, allow_blank=True, default="")
    idempotency_key = serializers.CharField(max_length=64, required=False, allow_blank=True)


class DonationVerifySerializer(serializers.Serializer):
    order_id = serializers.CharField(max_length=80)
    payment_id = serializers.CharField(max_length=80)
    signature = serializers.CharField(max_length=256)


class WalletTransactionSerializer(serializers.ModelSerializer):
    worker_id = serializers.IntegerField(source="wallet.worker.id", read_only=True)
    worker_code = serializers.CharField(source="wallet.worker.worker_code", read_only=True)
    worker_name = serializers.CharField(source="wallet.worker.full_name", read_only=True)
    department_id = serializers.IntegerField(source="wallet.worker.department_id", read_only=True)
    department_name = serializers.CharField(source="wallet.worker.department.name", read_only=True)
    performed_by_name = serializers.CharField(source="performed_by.full_name", read_only=True)
    credit_amount = serializers.SerializerMethodField()
    debit_amount = serializers.SerializerMethodField()

    class Meta:
        model = WalletTransaction
        fields = [
            "id",
            "worker_id",
            "worker_code",
            "worker_name",
            "department_id",
            "department_name",
            "transaction_type",
            "amount",
            "credit_amount",
            "debit_amount",
            "balance_after",
            "reference_id",
            "distribution_batch",
            "withdrawal_request",
            "transaction_source",
            "reason",
            "status",
            "performed_by_name",
            "description",
            "created_at",
        ]

    def get_credit_amount(self, obj):
        if obj.transaction_type in (
            WalletTransaction.TransactionType.DISTRIBUTION_CREDIT,
            WalletTransaction.TransactionType.MANUAL_CREDIT,
            WalletTransaction.TransactionType.WITHDRAWAL_REFUND,
            WalletTransaction.TransactionType.COMPENSATING_CREDIT,
        ):
            return str(obj.amount)
        return "0.00"

    def get_debit_amount(self, obj):
        if obj.transaction_type in (
            WalletTransaction.TransactionType.WITHDRAWAL_HOLD,
            WalletTransaction.TransactionType.WITHDRAWAL_SUCCESS,
        ):
            return str(obj.amount)
        return "0.00"


class ManualWalletCreditSerializer(serializers.Serializer):
    department = serializers.IntegerField()
    worker = serializers.IntegerField()
    amount = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        min_value=Decimal("1.00"),
    )
    description = serializers.CharField(required=False, allow_blank=True, default="")
    reason = serializers.CharField(min_length=3, max_length=255)


class WorkerWalletSerializer(serializers.ModelSerializer):
    worker_code = serializers.CharField(source="worker.worker_code", read_only=True)
    worker_name = serializers.CharField(source="worker.full_name", read_only=True)
    department_name = serializers.CharField(source="worker.department.name", read_only=True)

    class Meta:
        model = WorkerWallet
        fields = [
            "id",
            "worker_code",
            "worker_name",
            "department_name",
            "available_balance",
            "pending_withdrawal_balance",
            "total_received",
            "total_withdrawn",
            "updated_at",
        ]


class DistributionDetailSerializer(serializers.ModelSerializer):
    worker_code = serializers.CharField(source="worker.worker_code", read_only=True)
    worker_name = serializers.CharField(source="worker.full_name", read_only=True)

    class Meta:
        model = DistributionDetail
        fields = [
            "id",
            "worker",
            "worker_code",
            "worker_name",
            "allocated_amount",
            "status",
            "created_at",
        ]


class DistributionBatchSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True)
    department_code = serializers.CharField(source="department.code", read_only=True)
    approved_by_name = serializers.CharField(source="approved_by.full_name", read_only=True)
    details = DistributionDetailSerializer(many=True, read_only=True)

    class Meta:
        model = DistributionBatch
        fields = [
            "id",
            "batch_code",
            "department",
            "department_name",
            "department_code",
            "policy",
            "threshold_snapshot",
            "available_balance_snapshot",
            "total_allocated_amount",
            "per_worker_amount",
            "remainder_retained",
            "eligible_workers_count",
            "status",
            "triggered_by",
            "approved_by_name",
            "executed_at",
            "created_at",
            "details",
        ]


class WithdrawalRequestSerializer(serializers.ModelSerializer):
    worker_code = serializers.CharField(source="worker.worker_code", read_only=True)
    worker_name = serializers.CharField(source="worker.full_name", read_only=True)
    department_name = serializers.CharField(source="worker.department.name", read_only=True)

    class Meta:
        model = WithdrawalRequest
        fields = [
            "id",
            "request_code",
            "worker",
            "worker_code",
            "worker_name",
            "department_name",
            "method",
            "amount",
            "upi_id",
            "beneficiary_snapshot",
            "status",
            "payout_provider",
            "payout_reference_id",
            "failure_reason",
            "refund_processed",
            "completed_at",
            "created_at",
            "updated_at",
        ]


class WithdrawalCreateSerializer(serializers.Serializer):
    method = serializers.ChoiceField(choices=WithdrawalRequest.Method.choices)
    amount = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        min_value=Decimal("1.00"),
    )
    upi_id = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    bank_account_id = serializers.IntegerField(required=False, allow_null=True)
