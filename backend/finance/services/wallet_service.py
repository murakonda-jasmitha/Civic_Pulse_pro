import uuid
from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from accounts.models import AdminAuditLog
from departments.models import Department
from finance.models import (
    DepartmentAccount,
    DepartmentAccountTransaction,
    WalletTransaction,
    Worker,
    WorkerWallet,
)
from notifications.models import Notification


@transaction.atomic
def manual_credit_worker_wallet(
    *,
    department_id: int,
    worker_id: int,
    amount: Decimal,
    description: str,
    reason: str,
    admin_user,
) -> dict:
    """
    Authorized manual wallet credit funded strictly from the worker's department available fund.
    Debits DepartmentAccount, credits WorkerWallet, writes immutable ledgers, and records audit trail.
    """
    if amount < Decimal("1.00"):
        raise ValueError("Credit amount must be at least ₹1.00.")

    dept = Department.objects.select_for_update().get(id=department_id)
    account = DepartmentAccount.objects.select_for_update().get(department=dept)
    worker = (
        Worker.objects.select_for_update()
        .select_related("department", "user")
        .get(id=worker_id)
    )

    if worker.department_id != dept.id:
        raise ValueError(
            f"Worker {worker.worker_code} belongs to {worker.department.name}, not {dept.name}."
        )
    if not worker.is_eligible_for_distribution:
        raise ValueError("Selected worker is inactive or ineligible to receive wallet credits.")
    if account.available_balance < amount:
        raise ValueError(
            f"Insufficient {dept.name} available fund (Available: ₹{account.available_balance}, Requested: ₹{amount})."
        )

    wallet, _ = WorkerWallet.objects.select_for_update().get_or_create(worker=worker)

    # Debit department account
    account.available_balance = (account.available_balance - amount).quantize(Decimal("0.01"))
    account.total_distributed = (account.total_distributed + amount).quantize(Decimal("0.01"))
    account.save(update_fields=["available_balance", "total_distributed", "updated_at"])

    tx_suffix = uuid.uuid4().hex[:8].upper()
    stamp = timezone.now().strftime("%Y%m%d")
    dept_ref = f"DEPT-MAN-{stamp}-{tx_suffix}"
    wallet_ref = f"WLT-MAN-{stamp}-{tx_suffix}"

    DepartmentAccountTransaction.objects.create(
        account=account,
        transaction_type=DepartmentAccountTransaction.TransactionType.MANUAL_CREDIT_DEBIT,
        amount=amount,
        balance_after=account.available_balance,
        reference_id=dept_ref,
        description=f"Manual wallet credit to {worker.worker_code} ({worker.full_name}): {reason}",
        metadata={
            "worker_id": worker.id,
            "worker_code": worker.worker_code,
            "performed_by": admin_user.username,
            "reason": reason,
        },
    )

    # Credit worker wallet
    wallet.available_balance = (wallet.available_balance + amount).quantize(Decimal("0.01"))
    wallet.total_received = (wallet.total_received + amount).quantize(Decimal("0.01"))
    wallet.save(update_fields=["available_balance", "total_received", "updated_at"])

    w_tx = WalletTransaction.objects.create(
        wallet=wallet,
        transaction_type=WalletTransaction.TransactionType.MANUAL_CREDIT,
        amount=amount,
        balance_after=wallet.available_balance,
        reference_id=wallet_ref,
        transaction_source="ADMIN_MANUAL_CREDIT",
        reason=reason,
        status="SUCCESS",
        performed_by=admin_user,
        description=description or f"Manual credit from {dept.name}: {reason}",
    )

    Notification.objects.create(
        recipient=worker.user,
        notification_type=Notification.NotificationType.WALLET_CREDITED,
        title=f"Wallet Credited: ₹{amount}",
        message=(
            f"Administrator credited ₹{amount} from {dept.name} funds to your wallet "
            f"(Ref: {wallet_ref}). Reason: {reason}"
        ),
    )

    AdminAuditLog.objects.create(
        actor=admin_user,
        action="MANUAL_WALLET_CREDIT",
        target_type="WorkerWallet",
        target_id=worker.worker_code,
        details={
            "department": dept.name,
            "amount": str(amount),
            "reason": reason,
            "reference_id": wallet_ref,
        },
    )

    return {
        "transaction_id": w_tx.reference_id,
        "department_transaction_id": dept_ref,
        "worker_id": worker.id,
        "worker_code": worker.worker_code,
        "worker_name": worker.full_name,
        "department_name": dept.name,
        "amount": str(amount),
        "wallet_balance_after": str(wallet.available_balance),
        "department_balance_after": str(account.available_balance),
        "reason": reason,
        "performed_by": admin_user.full_name,
        "created_at": w_tx.created_at,
    }
