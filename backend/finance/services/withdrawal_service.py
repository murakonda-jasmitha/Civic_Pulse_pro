import uuid
from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from accounts.email_utils import send_withdrawal_status_email
from accounts.models import AdminAuditLog
from finance.models import (
    WalletTransaction,
    WithdrawalRequest,
    Worker,
    WorkerBankAccount,
    WorkerWallet,
)
from finance.services.gateway_service import initiate_payout_transfer
from finance.utils.crypto import validate_upi_id
from notifications.models import Notification


def _generate_withdrawal_code() -> str:
    stamp = timezone.now().strftime("%Y%m%d")
    return f"WDR-{stamp}-{uuid.uuid4().hex[:6].upper()}"


@transaction.atomic
def create_withdrawal_request(
    *,
    worker: Worker,
    method: str,
    amount: Decimal,
    upi_id: str = "",
    bank_account_id: int | None = None,
) -> WithdrawalRequest:
    if not worker.is_active or worker.employment_status != Worker.EmploymentStatus.ACTIVE or not worker.user.is_active:
        raise ValueError("Inactive workers cannot submit withdrawal requests.")
    if amount < Decimal("1.00"):
        raise ValueError("Withdrawal amount must be at least ₹1.00.")

    wallet = WorkerWallet.objects.select_for_update().get(worker=worker)
    if wallet.available_balance < amount:
        raise ValueError("Insufficient available wallet balance for this withdrawal.")

    snapshot = {}
    bank_obj = None
    clean_upi = ""

    if method == WithdrawalRequest.Method.UPI:
        clean_upi = validate_upi_id(upi_id or worker.upi_id)
        if not clean_upi:
            raise ValueError("A valid UPI ID is required for UPI withdrawal.")
        if worker.upi_id != clean_upi:
            worker.upi_id = clean_upi
            worker.save(update_fields=["upi_id", "updated_at"])
        snapshot = {"method": "UPI", "upi_id": clean_upi}
    elif method == WithdrawalRequest.Method.BANK:
        if not bank_account_id:
            raise ValueError("Select a registered bank account for bank withdrawal.")
        bank_obj = WorkerBankAccount.objects.filter(
            id=bank_account_id, worker=worker
        ).first()
        if not bank_obj:
            raise ValueError("Selected bank account does not belong to this worker.")
        snapshot = {
            "method": "BANK",
            "account_holder_name": bank_obj.account_holder_name,
            "masked_account_number": bank_obj.masked_account_number,
            "ifsc_code": bank_obj.ifsc_code,
            "bank_name": bank_obj.bank_name,
        }
    else:
        raise ValueError("Unsupported withdrawal method.")

    # Reserve funds from available_balance into pending_withdrawal_balance
    wallet.available_balance = (wallet.available_balance - amount).quantize(Decimal("0.01"))
    wallet.pending_withdrawal_balance = (
        wallet.pending_withdrawal_balance + amount
    ).quantize(Decimal("0.01"))
    wallet.save(update_fields=["available_balance", "pending_withdrawal_balance", "updated_at"])

    req_code = _generate_withdrawal_code()
    wdr = WithdrawalRequest.objects.create(
        request_code=req_code,
        worker=worker,
        wallet=wallet,
        method=method,
        amount=amount,
        upi_id=clean_upi,
        bank_account=bank_obj,
        beneficiary_snapshot=snapshot,
        status=WithdrawalRequest.Status.PENDING,
    )

    WalletTransaction.objects.create(
        wallet=wallet,
        transaction_type=WalletTransaction.TransactionType.WITHDRAWAL_HOLD,
        amount=amount,
        balance_after=wallet.available_balance,
        reference_id=f"WLT-HLD-{req_code}",
        withdrawal_request=wdr,
        transaction_source="WORKER_WITHDRAWAL",
        reason=f"{method} withdrawal hold",
        status="PENDING",
        performed_by=worker.user,
        description=f"Funds reserved for {method} withdrawal request {req_code}.",
    )

    Notification.objects.create(
        recipient=worker.user,
        notification_type=Notification.NotificationType.WITHDRAWAL_SUBMITTED,
        title=f"Withdrawal Requested: {req_code}",
        message=f"₹{amount} has been reserved from your wallet for {method} payout.",
    )
    return wdr


@transaction.atomic
def approve_and_dispatch_withdrawal(withdrawal_id: int, admin_user) -> WithdrawalRequest:
    """Admin approves withdrawal and dispatches payout request to provider (status -> PROCESSING)."""
    wdr = (
        WithdrawalRequest.objects.select_for_update()
        .select_related("worker__user")
        .get(id=withdrawal_id)
    )
    if wdr.status not in (
        WithdrawalRequest.Status.PENDING,
        WithdrawalRequest.Status.APPROVED,
    ):
        raise ValueError(f"Cannot dispatch payout for withdrawal in status {wdr.status}.")
    if not wdr.worker.is_active or not wdr.worker.user.is_active:
        raise ValueError("Cannot dispatch payout for an inactive worker.")

    wdr.status = WithdrawalRequest.Status.APPROVED
    wdr.processed_by = admin_user
    wdr.save(update_fields=["status", "processed_by", "updated_at"])

    payout_info = initiate_payout_transfer(wdr)
    wdr.payout_provider = payout_info["provider"]
    wdr.payout_reference_id = payout_info["payout_reference_id"]
    wdr.status = WithdrawalRequest.Status.PROCESSING
    wdr.save(
        update_fields=[
            "payout_provider",
            "payout_reference_id",
            "status",
            "updated_at",
        ]
    )

    AdminAuditLog.objects.create(
        actor=admin_user,
        action="WITHDRAWAL_DISPATCHED",
        target_type="WithdrawalRequest",
        target_id=wdr.request_code,
        details={
            "amount": str(wdr.amount),
            "method": wdr.method,
            "payout_reference_id": wdr.payout_reference_id,
        },
    )
    return wdr


@transaction.atomic
def finalize_withdrawal_outcome(
    *,
    withdrawal_id: int | None = None,
    payout_reference_id: str | None = None,
    outcome: str,
    failure_reason: str = "",
    actor=None,
) -> WithdrawalRequest:
    """
    Finalize payout status ONLY from verified provider/webhook response or admin rejection.
    On FAILED/REJECTED, refunds reserved funds back to available_balance exactly once.
    """
    if withdrawal_id is not None:
        wdr = WithdrawalRequest.objects.select_for_update().get(id=withdrawal_id)
    elif payout_reference_id:
        wdr = WithdrawalRequest.objects.select_for_update().get(
            payout_reference_id=payout_reference_id
        )
    else:
        raise ValueError("withdrawal_id or payout_reference_id is required.")

    wallet = WorkerWallet.objects.select_for_update().get(id=wdr.wallet_id)

    if outcome == WithdrawalRequest.Status.SUCCESSFUL:
        if wdr.status == WithdrawalRequest.Status.SUCCESSFUL:
            return wdr
        if wdr.status not in (
            WithdrawalRequest.Status.APPROVED,
            WithdrawalRequest.Status.PROCESSING,
        ):
            raise ValueError(
                f"Cannot mark withdrawal successful from status {wdr.status} without payout dispatch."
            )
        if not wdr.payout_reference_id:
            raise ValueError("Verified payout reference ID is required before marking successful.")

        wallet.pending_withdrawal_balance = max(
            Decimal("0.00"),
            (wallet.pending_withdrawal_balance - wdr.amount).quantize(Decimal("0.01")),
        )
        wallet.total_withdrawn = (wallet.total_withdrawn + wdr.amount).quantize(Decimal("0.01"))
        wallet.save(
            update_fields=["pending_withdrawal_balance", "total_withdrawn", "updated_at"]
        )

        wdr.status = WithdrawalRequest.Status.SUCCESSFUL
        wdr.completed_at = timezone.now()
        if actor:
            wdr.processed_by = actor
        wdr.save(update_fields=["status", "completed_at", "processed_by", "updated_at"])

        WalletTransaction.objects.create(
            wallet=wallet,
            transaction_type=WalletTransaction.TransactionType.WITHDRAWAL_SUCCESS,
            amount=wdr.amount,
            balance_after=wallet.available_balance,
            reference_id=f"WLT-PAY-{wdr.request_code}",
            withdrawal_request=wdr,
            transaction_source="PAYOUT_SETTLEMENT",
            reason=f"{wdr.method} payout confirmed",
            status="SUCCESS",
            performed_by=actor,
            description=(
                f"Payout confirmed ({wdr.payout_reference_id}) via {wdr.method}."
            ),
        )
        Notification.objects.create(
            recipient=wdr.worker.user,
            notification_type=Notification.NotificationType.WITHDRAWAL_COMPLETED,
            title=f"Withdrawal Successful: {wdr.request_code}",
            message=f"₹{wdr.amount} transfer completed (Ref: {wdr.payout_reference_id}).",
        )
        send_withdrawal_status_email(wdr)
        return wdr

    if outcome == WithdrawalRequest.Status.REVERSED:
        if wdr.status == WithdrawalRequest.Status.REVERSED and wdr.refund_processed:
            return wdr
        was_settled = wdr.status == WithdrawalRequest.Status.SUCCESSFUL
        if not wdr.refund_processed:
            if was_settled:
                wallet.total_withdrawn = max(
                    Decimal("0.00"),
                    (wallet.total_withdrawn - wdr.amount).quantize(Decimal("0.01")),
                )
                tx_type = WalletTransaction.TransactionType.COMPENSATING_CREDIT
                tx_ref = f"WLT-REV-{wdr.request_code}"
            else:
                wallet.pending_withdrawal_balance = max(
                    Decimal("0.00"),
                    (wallet.pending_withdrawal_balance - wdr.amount).quantize(Decimal("0.01")),
                )
                tx_type = WalletTransaction.TransactionType.WITHDRAWAL_REFUND
                tx_ref = f"WLT-RFD-{wdr.request_code}"

            wallet.available_balance = (wallet.available_balance + wdr.amount).quantize(Decimal("0.01"))
            wallet.save(
                update_fields=[
                    "pending_withdrawal_balance",
                    "total_withdrawn",
                    "available_balance",
                    "updated_at",
                ]
            )
            wdr.refund_processed = True
            WalletTransaction.objects.create(
                wallet=wallet,
                transaction_type=tx_type,
                amount=wdr.amount,
                balance_after=wallet.available_balance,
                reference_id=tx_ref,
                withdrawal_request=wdr,
                transaction_source="PAYOUT_REVERSAL",
                reason=failure_reason or "Payout reversed by bank/gateway",
                status="SUCCESS",
                performed_by=actor,
                description=f"Payout reversal credited back to wallet: {failure_reason or 'Gateway reversal'}",
            )

        wdr.status = WithdrawalRequest.Status.REVERSED
        wdr.failure_reason = failure_reason or "Payout reversed by beneficiary bank."
        if actor:
            wdr.processed_by = actor
        wdr.save(
            update_fields=[
                "status",
                "failure_reason",
                "refund_processed",
                "processed_by",
                "updated_at",
            ]
        )
        Notification.objects.create(
            recipient=wdr.worker.user,
            notification_type=Notification.NotificationType.WITHDRAWAL_FAILED,
            title=f"Withdrawal Reversed: {wdr.request_code}",
            message=f"₹{wdr.amount} was returned to your available balance due to payout reversal.",
        )
        AdminAuditLog.objects.create(
            actor=actor,
            action="WITHDRAWAL_REVERSED",
            target_type="WithdrawalRequest",
            target_id=wdr.request_code,
            details={"amount": str(wdr.amount), "was_settled": was_settled},
        )
        send_withdrawal_status_email(wdr)
        return wdr

    if outcome in (WithdrawalRequest.Status.FAILED, WithdrawalRequest.Status.REJECTED):
        if wdr.status in (WithdrawalRequest.Status.FAILED, WithdrawalRequest.Status.REJECTED) and wdr.refund_processed:
            return wdr
        if wdr.status == WithdrawalRequest.Status.SUCCESSFUL:
            raise ValueError("Cannot fail or reject an already successful withdrawal.")

        if not wdr.refund_processed:
            wallet.pending_withdrawal_balance = max(
                Decimal("0.00"),
                (wallet.pending_withdrawal_balance - wdr.amount).quantize(Decimal("0.01")),
            )
            wallet.available_balance = (wallet.available_balance + wdr.amount).quantize(Decimal("0.01"))
            wallet.save(
                update_fields=["pending_withdrawal_balance", "available_balance", "updated_at"]
            )
            wdr.refund_processed = True

            WalletTransaction.objects.create(
                wallet=wallet,
                transaction_type=WalletTransaction.TransactionType.WITHDRAWAL_REFUND,
                amount=wdr.amount,
                balance_after=wallet.available_balance,
                reference_id=f"WLT-RFD-{wdr.request_code}",
                withdrawal_request=wdr,
                transaction_source="PAYOUT_REFUND",
                reason=failure_reason or "Payout declined or failed",
                status="SUCCESS",
                performed_by=actor,
                description=f"Reserved funds returned ({outcome}): {failure_reason or 'Payout declined'}",
            )

        wdr.status = outcome
        wdr.failure_reason = failure_reason or "Payout declined or failed."
        if actor:
            wdr.processed_by = actor
        wdr.save(
            update_fields=[
                "status",
                "failure_reason",
                "refund_processed",
                "processed_by",
                "updated_at",
            ]
        )

        Notification.objects.create(
            recipient=wdr.worker.user,
            notification_type=Notification.NotificationType.WITHDRAWAL_FAILED,
            title=f"Withdrawal {outcome.title()}: {wdr.request_code}",
            message=f"₹{wdr.amount} was refunded to your available wallet balance. Reason: {wdr.failure_reason}",
        )
        if actor:
            AdminAuditLog.objects.create(
                actor=actor,
                action=f"WITHDRAWAL_{outcome}",
                target_type="WithdrawalRequest",
                target_id=wdr.request_code,
                details={"amount": str(wdr.amount), "reason": wdr.failure_reason},
            )
        send_withdrawal_status_email(wdr)
        return wdr

    raise ValueError("Outcome must be SUCCESSFUL, FAILED, REJECTED, or REVERSED.")
