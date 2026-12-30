from decimal import Decimal
from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone
from finance.utils.crypto import (
    decrypt_sensitive_value,
    encrypt_sensitive_value,
    mask_account_number,
)


class DepartmentAccount(models.Model):
    """Isolated financial account per municipal department. Funds never cross departments."""

    department = models.OneToOneField(
        "departments.Department",
        on_delete=models.PROTECT,
        related_name="financial_account",
    )
    total_donations_collected = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    available_balance = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    total_distributed = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "department_accounts"
        ordering = ["department__name"]

    def __str__(self) -> str:
        return f"{self.department.name} Account (Avail: {self.available_balance})"


class DepartmentAccountTransaction(models.Model):
    """Immutable financial ledger for department account credits and distribution debits."""

    class TransactionType(models.TextChoices):
        DONATION_CREDIT = "DONATION_CREDIT", "Donation Credit"
        DISTRIBUTION_DEBIT = "DISTRIBUTION_DEBIT", "Distribution Debit"
        MANUAL_CREDIT_DEBIT = "MANUAL_CREDIT_DEBIT", "Manual Worker Credit Debit"
        DONATION_REFUND_DEBIT = "DONATION_REFUND_DEBIT", "Donation Refund Debit"
        COMPENSATING_ADJUSTMENT = "COMPENSATING_ADJUSTMENT", "Compensating Adjustment"

    account = models.ForeignKey(
        DepartmentAccount,
        on_delete=models.PROTECT,
        related_name="transactions",
    )
    transaction_type = models.CharField(
        max_length=32,
        choices=TransactionType.choices,
        db_index=True,
    )
    amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    balance_after = models.DecimalField(max_digits=14, decimal_places=2)
    reference_id = models.CharField(max_length=64, unique=True, db_index=True)
    description = models.TextField(blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "department_account_transactions"
        ordering = ["-created_at", "-id"]

    def __str__(self) -> str:
        return f"{self.reference_id} ({self.transaction_type}: {self.amount})"


class Worker(models.Model):
    """Registered municipal worker eligible for department fund distributions."""

    class EmploymentStatus(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        INACTIVE = "INACTIVE", "Inactive"
        ON_LEAVE = "ON_LEAVE", "On Leave"
        TERMINATED = "TERMINATED", "Terminated"

    worker_code = models.CharField(max_length=32, unique=True, db_index=True)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="worker_profile",
    )
    department = models.ForeignKey(
        "departments.Department",
        on_delete=models.PROTECT,
        related_name="workers",
    )
    full_name = models.CharField(max_length=150)
    mobile_number = models.CharField(max_length=20)
    email = models.EmailField(unique=True)
    designation = models.CharField(max_length=120)
    address = models.TextField(blank=True)
    joining_date = models.DateField(default=timezone.localdate)
    employment_status = models.CharField(
        max_length=20,
        choices=EmploymentStatus.choices,
        default=EmploymentStatus.ACTIVE,
        db_index=True,
    )
    is_active = models.BooleanField(default=True, db_index=True)
    upi_id = models.CharField(max_length=100, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "workers"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["department", "is_active", "employment_status"]),
        ]

    @property
    def is_eligible_for_distribution(self) -> bool:
        return self.is_active and self.employment_status == self.EmploymentStatus.ACTIVE

    def __str__(self) -> str:
        return f"{self.worker_code} - {self.full_name}"


class WorkerBankAccount(models.Model):
    """Encrypted bank/UPI beneficiary record for a worker (never stores PINs/OTPs/passwords)."""

    worker = models.ForeignKey(
        Worker,
        on_delete=models.CASCADE,
        related_name="bank_accounts",
    )
    account_holder_name = models.CharField(max_length=150)
    encrypted_account_number = models.TextField(blank=True)
    account_number_last4 = models.CharField(max_length=4, blank=True)
    ifsc_code = models.CharField(max_length=11, blank=True)
    bank_name = models.CharField(max_length=120, blank=True)
    upi_id = models.CharField(max_length=100, blank=True)
    is_primary = models.BooleanField(default=True)
    is_verified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "worker_bank_accounts"
        ordering = ["-is_primary", "-created_at"]

    def set_account_number(self, plain_number: str):
        clean = (plain_number or "").strip()
        self.encrypted_account_number = encrypt_sensitive_value(clean)
        self.account_number_last4 = clean[-4:] if len(clean) >= 4 else clean

    def get_account_number(self) -> str:
        return decrypt_sensitive_value(self.encrypted_account_number)

    @property
    def masked_account_number(self) -> str:
        if not self.account_number_last4:
            return ""
        return mask_account_number("X" * 8 + self.account_number_last4)

    def __str__(self) -> str:
        return f"{self.worker.worker_code} ({self.bank_name or self.upi_id})"


class Donation(models.Model):
    """Department-targeted donation with backend payment gateway & webhook verification."""

    class Status(models.TextChoices):
        INITIATED = "INITIATED", "Initiated"
        PENDING_VERIFICATION = "PENDING_VERIFICATION", "Pending Verification"
        SUCCESS = "SUCCESS", "Success"
        FAILED = "FAILED", "Failed"
        REFUNDED = "REFUNDED", "Refunded"

    class GatewayProvider(models.TextChoices):
        RAZORPAY = "RAZORPAY", "Razorpay"
        SANDBOX_HMAC = "SANDBOX_HMAC", "Signed Sandbox Gateway"

    transaction_id = models.CharField(max_length=40, unique=True, db_index=True)
    department = models.ForeignKey(
        "departments.Department",
        on_delete=models.PROTECT,
        related_name="donations",
    )
    donor_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="donations",
    )
    donor_name = models.CharField(max_length=150)
    donor_email = models.EmailField()
    donor_phone = models.CharField(max_length=20, blank=True)
    amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("1.00"))],
    )
    currency = models.CharField(max_length=10, default="INR")
    gateway_provider = models.CharField(
        max_length=24,
        choices=GatewayProvider.choices,
        default=GatewayProvider.SANDBOX_HMAC,
    )
    gateway_order_id = models.CharField(max_length=80, unique=True, db_index=True)
    gateway_payment_id = models.CharField(
        max_length=80, unique=True, null=True, blank=True
    )
    gateway_signature = models.CharField(max_length=256, blank=True)
    idempotency_key = models.CharField(max_length=64, unique=True, db_index=True)
    status = models.CharField(
        max_length=30,
        choices=Status.choices,
        default=Status.INITIATED,
        db_index=True,
    )
    credited_to_department = models.BooleanField(default=False, db_index=True)
    receipt_number = models.CharField(
        max_length=40, unique=True, null=True, blank=True
    )
    note = models.TextField(blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "donations"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["department", "status", "-created_at"]),
            models.Index(fields=["donor_user", "-created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.transaction_id} -> {self.department.name} ({self.amount} {self.status})"


class WorkerWallet(models.Model):
    """Independent digital wallet linked 1-to-1 with a Worker."""

    worker = models.OneToOneField(
        Worker,
        on_delete=models.CASCADE,
        related_name="wallet",
    )
    available_balance = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    pending_withdrawal_balance = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    total_received = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    total_withdrawn = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "worker_wallets"

    def __str__(self) -> str:
        return f"Wallet({self.worker.worker_code}: {self.available_balance})"


class DistributionBatch(models.Model):
    """Department-isolated fund distribution batch triggered on threshold or admin approval."""

    class Status(models.TextChoices):
        PENDING_APPROVAL = "PENDING_APPROVAL", "Pending Approval"
        APPROVED = "APPROVED", "Approved"
        EXECUTED = "EXECUTED", "Executed"
        CANCELLED = "CANCELLED", "Cancelled"
        FAILED = "FAILED", "Failed"

    class TriggerSource(models.TextChoices):
        AUTO_THRESHOLD = "AUTO_THRESHOLD", "Auto Threshold"
        MANUAL_ADMIN = "MANUAL_ADMIN", "Manual Admin Trigger"

    batch_code = models.CharField(max_length=40, unique=True, db_index=True)
    department = models.ForeignKey(
        "departments.Department",
        on_delete=models.PROTECT,
        related_name="distribution_batches",
    )
    policy = models.CharField(max_length=20, default="EQUAL")
    threshold_snapshot = models.DecimalField(max_digits=14, decimal_places=2)
    available_balance_snapshot = models.DecimalField(max_digits=14, decimal_places=2)
    total_allocated_amount = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    per_worker_amount = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    remainder_retained = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    eligible_workers_count = models.PositiveIntegerField(default=0)
    status = models.CharField(
        max_length=24,
        choices=Status.choices,
        default=Status.PENDING_APPROVAL,
        db_index=True,
    )
    triggered_by = models.CharField(
        max_length=24,
        choices=TriggerSource.choices,
        default=TriggerSource.AUTO_THRESHOLD,
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="approved_distributions",
    )
    idempotency_key = models.CharField(max_length=64, unique=True, db_index=True)
    notes = models.TextField(blank=True)
    executed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "distribution_batches"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.batch_code} ({self.department.name} - {self.status})"


class WithdrawalRequest(models.Model):
    """Worker wallet payout request supporting UPI and Bank Account transfers."""

    class Method(models.TextChoices):
        UPI = "UPI", "UPI Transfer"
        BANK = "BANK", "Bank Account Transfer"

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        APPROVED = "APPROVED", "Approved"
        PROCESSING = "PROCESSING", "Processing"
        SUCCESSFUL = "SUCCESSFUL", "Successful"
        FAILED = "FAILED", "Failed"
        REJECTED = "REJECTED", "Rejected"
        REVERSED = "REVERSED", "Reversed"

    request_code = models.CharField(max_length=40, unique=True, db_index=True)
    worker = models.ForeignKey(
        Worker,
        on_delete=models.PROTECT,
        related_name="withdrawals",
    )
    wallet = models.ForeignKey(
        WorkerWallet,
        on_delete=models.PROTECT,
        related_name="withdrawals",
    )
    method = models.CharField(max_length=12, choices=Method.choices)
    amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("1.00"))],
    )
    upi_id = models.CharField(max_length=100, blank=True)
    bank_account = models.ForeignKey(
        WorkerBankAccount,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="withdrawals",
    )
    beneficiary_snapshot = models.JSONField(default=dict, blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    payout_provider = models.CharField(max_length=32, default="SANDBOX_PAYOUT")
    payout_reference_id = models.CharField(
        max_length=80, unique=True, null=True, blank=True
    )
    failure_reason = models.TextField(blank=True)
    refund_processed = models.BooleanField(default=False)
    processed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="processed_withdrawals",
    )
    completed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "withdrawal_requests"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["worker", "status", "-created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.request_code} ({self.worker.worker_code}: {self.amount} {self.status})"


class WalletTransaction(models.Model):
    """Immutable worker wallet financial ledger."""

    class TransactionType(models.TextChoices):
        DISTRIBUTION_CREDIT = "DISTRIBUTION_CREDIT", "Distribution Credit"
        MANUAL_CREDIT = "MANUAL_CREDIT", "Manual Department Credit"
        WITHDRAWAL_HOLD = "WITHDRAWAL_HOLD", "Withdrawal Reserved"
        WITHDRAWAL_SUCCESS = "WITHDRAWAL_SUCCESS", "Withdrawal Completed"
        WITHDRAWAL_REFUND = "WITHDRAWAL_REFUND", "Withdrawal Refunded"
        COMPENSATING_CREDIT = "COMPENSATING_CREDIT", "Compensating Credit"

    wallet = models.ForeignKey(
        WorkerWallet,
        on_delete=models.PROTECT,
        related_name="transactions",
    )
    transaction_type = models.CharField(
        max_length=32,
        choices=TransactionType.choices,
        db_index=True,
    )
    amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    balance_after = models.DecimalField(max_digits=14, decimal_places=2)
    reference_id = models.CharField(max_length=64, unique=True, db_index=True)
    distribution_batch = models.ForeignKey(
        DistributionBatch,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="wallet_transactions",
    )
    withdrawal_request = models.ForeignKey(
        WithdrawalRequest,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="wallet_transactions",
    )
    transaction_source = models.CharField(max_length=40, default="SYSTEM", db_index=True)
    reason = models.CharField(max_length=255, blank=True)
    status = models.CharField(max_length=24, default="SUCCESS")
    performed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="performed_wallet_transactions",
    )
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "wallet_transactions"
        ordering = ["-created_at", "-id"]

    def __str__(self) -> str:
        return f"{self.reference_id} ({self.transaction_type}: {self.amount})"


class DistributionDetail(models.Model):
    """Per-worker allocation line item inside a DistributionBatch."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        CREDITED = "CREDITED", "Credited"

    batch = models.ForeignKey(
        DistributionBatch,
        on_delete=models.CASCADE,
        related_name="details",
    )
    worker = models.ForeignKey(
        Worker,
        on_delete=models.PROTECT,
        related_name="distribution_details",
    )
    wallet = models.ForeignKey(
        WorkerWallet,
        on_delete=models.PROTECT,
        related_name="distribution_details",
    )
    allocated_amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
    )
    wallet_transaction = models.ForeignKey(
        WalletTransaction,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "distribution_details"
        constraints = [
            models.UniqueConstraint(
                fields=["batch", "worker"],
                name="unique_worker_per_distribution_batch",
            )
        ]

    def __str__(self) -> str:
        return f"{self.batch.batch_code} -> {self.worker.worker_code}: {self.allocated_amount}"
