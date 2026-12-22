from decimal import Decimal, ROUND_DOWN
import threading
import uuid
from django.db import transaction

_DEPT_LOCKS_GUARD = threading.Lock()
_DEPT_LOCKS: dict[int, threading.Lock] = {}


def _get_dept_lock(department_id: int) -> threading.Lock:
    with _DEPT_LOCKS_GUARD:
        lock = _DEPT_LOCKS.get(department_id)
        if lock is None:
            lock = threading.Lock()
            _DEPT_LOCKS[department_id] = lock
        return lock
from django.utils import timezone
from accounts.models import AdminAuditLog
from departments.models import Department
from finance.models import (
    DepartmentAccount,
    DepartmentAccountTransaction,
    DistributionBatch,
    DistributionDetail,
    WalletTransaction,
    Worker,
    WorkerWallet,
)
from notifications.models import Notification


def _generate_batch_code(dept_code: str) -> str:
    stamp = timezone.now().strftime("%Y%m%d")
    suffix = uuid.uuid4().hex[:6].upper()
    return f"DIST-{dept_code}-{stamp}-{suffix}"


def _execute_locked_distribution(
    *,
    batch: DistributionBatch,
    account: DepartmentAccount,
    workers: list[Worker],
    actor=None,
) -> DistributionBatch:
    """
    Execute an already-locked DistributionBatch against a locked DepartmentAccount.
    Debits department available_balance, credits each worker wallet, and writes immutable ledgers.
    """
    if batch.status == DistributionBatch.Status.EXECUTED:
        return batch

    total_to_debit = batch.total_allocated_amount
    if account.available_balance < total_to_debit:
        raise ValueError("Insufficient department available balance to execute distribution.")

    account.available_balance = (account.available_balance - total_to_debit).quantize(Decimal("0.01"))
    account.total_distributed = (account.total_distributed + total_to_debit).quantize(Decimal("0.01"))
    account.save(update_fields=["available_balance", "total_distributed", "updated_at"])

    DepartmentAccountTransaction.objects.create(
        account=account,
        transaction_type=DepartmentAccountTransaction.TransactionType.DISTRIBUTION_DEBIT,
        amount=total_to_debit,
        balance_after=account.available_balance,
        reference_id=f"DEPT-DEB-{batch.batch_code}",
        description=(
            f"Distributed {total_to_debit} across {len(workers)} active workers "
            f"in {batch.department.name} ({batch.per_worker_amount} each)."
        ),
        metadata={"batch_code": batch.batch_code, "workers_count": len(workers)},
    )

    worker_ids = [w.id for w in workers]
    wallets_by_worker = {
        w.worker_id: w
        for w in WorkerWallet.objects.select_for_update().filter(worker_id__in=worker_ids)
    }

    for worker in workers:
        wallet = wallets_by_worker.get(worker.id)
        if not wallet:
            wallet = WorkerWallet.objects.create(worker=worker)

        detail, _ = DistributionDetail.objects.get_or_create(
            batch=batch,
            worker=worker,
            defaults={
                "wallet": wallet,
                "allocated_amount": batch.per_worker_amount,
                "status": DistributionDetail.Status.PENDING,
            },
        )
        if detail.status == DistributionDetail.Status.CREDITED:
            continue

        credit_amount = detail.allocated_amount
        wallet.available_balance = (wallet.available_balance + credit_amount).quantize(Decimal("0.01"))
        wallet.total_received = (wallet.total_received + credit_amount).quantize(Decimal("0.01"))
        wallet.save(update_fields=["available_balance", "total_received", "updated_at"])

        w_tx = WalletTransaction.objects.create(
            wallet=wallet,
            transaction_type=WalletTransaction.TransactionType.DISTRIBUTION_CREDIT,
            amount=credit_amount,
            balance_after=wallet.available_balance,
            reference_id=f"WLT-CRD-{batch.batch_code}-{worker.id}",
            distribution_batch=batch,
            transaction_source="AUTO_DISTRIBUTION",
            reason=f"Department distribution batch {batch.batch_code}",
            status="SUCCESS",
            performed_by=actor,
            description=f"Department distribution credit from {batch.department.name} ({batch.batch_code}).",
        )
        detail.status = DistributionDetail.Status.CREDITED
        detail.wallet_transaction = w_tx
        detail.save(update_fields=["status", "wallet_transaction"])

        Notification.objects.create(
            recipient=worker.user,
            notification_type=Notification.NotificationType.WALLET_CREDITED,
            title=f"Wallet Credited: ₹{credit_amount}",
            message=(
                f"Your {batch.department.name} department distributed ₹{credit_amount} "
                f"to your wallet (Batch {batch.batch_code})."
            ),
        )

    batch.status = DistributionBatch.Status.EXECUTED
    batch.approved_by = actor
    batch.executed_at = timezone.now()
    batch.save(update_fields=["status", "approved_by", "executed_at", "updated_at"])

    if actor:
        AdminAuditLog.objects.create(
            actor=actor,
            action="DISTRIBUTION_EXECUTED",
            target_type="DistributionBatch",
            target_id=batch.batch_code,
            details={
                "department": batch.department.name,
                "total_allocated": str(batch.total_allocated_amount),
                "workers_count": len(workers),
                "remainder_retained": str(batch.remainder_retained),
            },
        )

    return batch


def evaluate_department_threshold(
    department_id: int,
    *,
    trigger_source: str = DistributionBatch.TriggerSource.AUTO_THRESHOLD,
    actor=None,
    force_manual: bool = False,
) -> dict:
    """
    Evaluate a single department's isolated available balance against its threshold.
    Handles concurrent invocations safely via per-department lock + select_for_update(),
    preserves rounding remainders, and retains funds if zero active eligible workers exist.
    """
    with _get_dept_lock(department_id):
        return _evaluate_department_threshold_locked(
            department_id,
            trigger_source=trigger_source,
            actor=actor,
            force_manual=force_manual,
        )


@transaction.atomic
def _evaluate_department_threshold_locked(
    department_id: int,
    *,
    trigger_source: str = DistributionBatch.TriggerSource.AUTO_THRESHOLD,
    actor=None,
    force_manual: bool = False,
) -> dict:
    dept = Department.objects.select_for_update().get(id=department_id)
    account, _ = DepartmentAccount.objects.select_for_update().get_or_create(department=dept)

    # Prevent duplicate pending approval batches for the same department
    existing_pending = (
        DistributionBatch.objects.select_for_update()
        .filter(department=dept, status=DistributionBatch.Status.PENDING_APPROVAL)
        .first()
    )
    if existing_pending:
        return {
            "triggered": False,
            "reason": "PENDING_BATCH_EXISTS",
            "batch": existing_pending,
        }

    threshold = dept.distribution_threshold
    available = account.available_balance

    if not force_manual and available < threshold:
        return {
            "triggered": False,
            "reason": "BELOW_THRESHOLD",
            "available_balance": str(available),
            "threshold": str(threshold),
        }

    if available <= Decimal("0.00"):
        return {
            "triggered": False,
            "reason": "ZERO_BALANCE",
        }

    workers = list(
        Worker.objects.select_for_update()
        .filter(
            department=dept,
            is_active=True,
            employment_status=Worker.EmploymentStatus.ACTIVE,
        )
        .select_related("user")
        .order_by("id")
    )
    if not workers:
        return {
            "triggered": False,
            "reason": "NO_ELIGIBLE_WORKERS",
            "available_balance": str(available),
        }

    # Distribute the configured threshold batch amount by default when balance >= threshold,
    # retaining any excess funds in DepartmentAccount for future distributions.
    distributable_pool = (
        min(available, threshold) if available >= threshold else available
    )
    count_dec = Decimal(len(workers))
    per_worker = (distributable_pool / count_dec).quantize(Decimal("0.01"), rounding=ROUND_DOWN)
    if per_worker <= Decimal("0.00"):
        return {
            "triggered": False,
            "reason": "AMOUNT_TOO_SMALL_FOR_SPLIT",
        }

    total_allocated = (per_worker * count_dec).quantize(Decimal("0.01"))
    remainder_retained = (available - total_allocated).quantize(Decimal("0.01"))

    batch_code = _generate_batch_code(dept.code)
    batch = DistributionBatch.objects.create(
        batch_code=batch_code,
        department=dept,
        policy=dept.distribution_policy,
        threshold_snapshot=threshold,
        available_balance_snapshot=distributable_pool,
        total_allocated_amount=total_allocated,
        per_worker_amount=per_worker,
        remainder_retained=remainder_retained,
        eligible_workers_count=len(workers),
        status=DistributionBatch.Status.PENDING_APPROVAL,
        triggered_by=trigger_source,
        idempotency_key=f"idem_{batch_code}",
    )

    wallets_by_worker = {
        w.worker_id: w
        for w in WorkerWallet.objects.filter(worker_id__in=[wk.id for wk in workers])
    }
    for worker in workers:
        wallet = wallets_by_worker.get(worker.id) or WorkerWallet.objects.create(worker=worker)
        DistributionDetail.objects.create(
            batch=batch,
            worker=worker,
            wallet=wallet,
            allocated_amount=per_worker,
            status=DistributionDetail.Status.PENDING,
        )

    auto_execute = (
        dept.auto_distribute_enabled
        and dept.distribution_policy == Department.DistributionPolicy.EQUAL
    )
    if auto_execute:
        _execute_locked_distribution(
            batch=batch,
            account=account,
            workers=workers,
            actor=actor,
        )

    return {
        "triggered": True,
        "executed": auto_execute,
        "batch": batch,
    }


@transaction.atomic
def approve_and_execute_batch(batch_id: int, admin_user) -> DistributionBatch:
    """Administrator review & approval of a PENDING_APPROVAL distribution batch."""
    batch = (
        DistributionBatch.objects.select_for_update()
        .select_related("department")
        .get(id=batch_id)
    )
    if batch.status == DistributionBatch.Status.EXECUTED:
        return batch
    if batch.status != DistributionBatch.Status.PENDING_APPROVAL:
        raise ValueError(f"Cannot approve batch in status {batch.status}.")

    account = DepartmentAccount.objects.select_for_update().get(department=batch.department)
    workers = [
        d.worker
        for d in batch.details.select_related("worker__user").order_by("id")
        if d.worker.is_eligible_for_distribution
    ]
    if not workers:
        raise ValueError("No eligible active workers remain in this department.")

    # Recalculate in case worker eligibility changed between staging and approval
    count_dec = Decimal(len(workers))
    pool = min(account.available_balance, batch.available_balance_snapshot)
    per_worker = (pool / count_dec).quantize(Decimal("0.01"), rounding=ROUND_DOWN)
    if per_worker <= Decimal("0.00"):
        raise ValueError("Insufficient department balance to split among active workers.")

    batch.per_worker_amount = per_worker
    batch.eligible_workers_count = len(workers)
    batch.total_allocated_amount = (per_worker * count_dec).quantize(Decimal("0.01"))
    batch.remainder_retained = (account.available_balance - batch.total_allocated_amount).quantize(Decimal("0.01"))
    batch.details.all().delete()
    for worker in workers:
        wallet, _ = WorkerWallet.objects.get_or_create(worker=worker)
        DistributionDetail.objects.create(
            batch=batch,
            worker=worker,
            wallet=wallet,
            allocated_amount=per_worker,
            status=DistributionDetail.Status.PENDING,
        )
    batch.save()

    return _execute_locked_distribution(
        batch=batch,
        account=account,
        workers=workers,
        actor=admin_user,
    )


def preview_department_distribution(department_id: int) -> dict:
    """Preview calculation for an Admin Distribute Funds confirmation dialog."""
    dept = Department.objects.get(id=department_id)
    account, _ = DepartmentAccount.objects.get_or_create(department=dept)
    workers = list(
        Worker.objects.filter(
            department=dept,
            is_active=True,
            employment_status=Worker.EmploymentStatus.ACTIVE,
        ).order_by("id")
    )
    count = len(workers)
    available = account.available_balance
    threshold = dept.distribution_threshold
    ready = available >= threshold and count > 0
    pool = min(available, threshold) if available >= threshold else Decimal("0.00")
    per_worker = (
        (pool / Decimal(count)).quantize(Decimal("0.01"), rounding=ROUND_DOWN)
        if (ready and count > 0)
        else Decimal("0.00")
    )
    total_allocated = (per_worker * Decimal(count)).quantize(Decimal("0.01"))
    remaining_after = (available - total_allocated).quantize(Decimal("0.01"))
    return {
        "department_id": dept.id,
        "department_name": dept.name,
        "department_code": dept.code,
        "available_balance": str(available),
        "distribution_threshold": str(threshold),
        "eligible_workers_count": count,
        "distribution_pool": str(pool),
        "per_worker_amount": str(per_worker),
        "total_allocated_amount": str(total_allocated),
        "remaining_after_distribution": str(remaining_after),
        "ready_for_distribution": ready,
    }


def admin_distribute_department_funds(
    department_id: int,
    admin_user,
    *,
    idempotency_key: str | None = None,
) -> DistributionBatch:
    """
    Revalidate threshold & eligible workers inside an atomic lock, execute pending or
    newly staged threshold distribution, and return the executed batch idempotently.
    """
    clean_idem = (idempotency_key or "").strip()
    with _get_dept_lock(department_id):
        with transaction.atomic():
            if clean_idem:
                prior = DistributionBatch.objects.select_for_update().filter(
                    department_id=department_id,
                    idempotency_key=clean_idem,
                    status=DistributionBatch.Status.EXECUTED,
                ).first()
                if prior:
                    return prior

            dept = Department.objects.select_for_update().get(id=department_id)
            account = DepartmentAccount.objects.select_for_update().get(department=dept)

            if account.available_balance < dept.distribution_threshold:
                raise ValueError(
                    f"{dept.name} available balance (₹{account.available_balance}) is below threshold (₹{dept.distribution_threshold})."
                )

            workers = list(
                Worker.objects.select_for_update()
                .filter(
                    department=dept,
                    is_active=True,
                    employment_status=Worker.EmploymentStatus.ACTIVE,
                )
                .select_related("user")
                .order_by("id")
            )
            if not workers:
                raise ValueError(f"No eligible active workers belong to {dept.name}.")

            existing_pending = (
                DistributionBatch.objects.select_for_update()
                .filter(department=dept, status=DistributionBatch.Status.PENDING_APPROVAL)
                .first()
            )
            count_dec = Decimal(len(workers))
            pool = min(account.available_balance, dept.distribution_threshold)
            per_worker = (pool / count_dec).quantize(Decimal("0.01"), rounding=ROUND_DOWN)
            if per_worker <= Decimal("0.00"):
                raise ValueError("Distribution pool is too small to split across active workers.")

            total_allocated = (per_worker * count_dec).quantize(Decimal("0.01"))
            remainder_retained = (account.available_balance - total_allocated).quantize(Decimal("0.01"))

            if existing_pending:
                batch = existing_pending
                if clean_idem:
                    batch.idempotency_key = clean_idem
                batch.available_balance_snapshot = pool
                batch.per_worker_amount = per_worker
                batch.total_allocated_amount = total_allocated
                batch.remainder_retained = remainder_retained
                batch.eligible_workers_count = len(workers)
                batch.details.all().delete()
                batch.save()
            else:
                batch_code = _generate_batch_code(dept.code)
                batch = DistributionBatch.objects.create(
                    batch_code=batch_code,
                    department=dept,
                    policy=dept.distribution_policy,
                    threshold_snapshot=dept.distribution_threshold,
                    available_balance_snapshot=pool,
                    total_allocated_amount=total_allocated,
                    per_worker_amount=per_worker,
                    remainder_retained=remainder_retained,
                    eligible_workers_count=len(workers),
                    status=DistributionBatch.Status.PENDING_APPROVAL,
                    triggered_by=DistributionBatch.TriggerSource.MANUAL_ADMIN,
                    idempotency_key=clean_idem or f"idem_{batch_code}",
                )

            for worker in workers:
                wallet, _ = WorkerWallet.objects.get_or_create(worker=worker)
                DistributionDetail.objects.create(
                    batch=batch,
                    worker=worker,
                    wallet=wallet,
                    allocated_amount=per_worker,
                    status=DistributionDetail.Status.PENDING,
                )

            return _execute_locked_distribution(
                batch=batch,
                account=account,
                workers=workers,
                actor=admin_user,
            )
