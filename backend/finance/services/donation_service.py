import uuid
from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from accounts.email_utils import send_donation_confirmation_email
from accounts.models import AdminAuditLog, CustomUser
from departments.models import Department
from finance.models import (
    DepartmentAccount,
    DepartmentAccountTransaction,
    Donation,
)
from notifications.models import Notification
from finance.services.distribution_service import evaluate_department_threshold
from finance.services.gateway_service import (
    create_donation_gateway_order,
    verify_amount_paise,
    verify_payment_signature,
)


def _generate_donation_tx_id() -> str:
    stamp = timezone.now().strftime("%Y%m%d")
    return f"DON-{stamp}-{uuid.uuid4().hex[:8].upper()}"


@transaction.atomic
def initiate_department_donation(
    *,
    department: Department,
    donor_user,
    donor_name: str,
    donor_email: str,
    donor_phone: str,
    amount: Decimal,
    note: str = "",
    idempotency_key: str | None = None,
) -> tuple[Donation, dict]:
    if not department.is_active:
        raise ValueError("Selected department is currently inactive.")

    idem = (idempotency_key or "").strip() or uuid.uuid4().hex
    existing = Donation.objects.filter(idempotency_key=idem).first()
    if existing:
        return existing, {
            "provider": existing.gateway_provider,
            "order_id": existing.gateway_order_id,
            "amount_paise": int((existing.amount * Decimal("100")).quantize(Decimal("1"))),
            "currency": existing.currency,
        }

    tx_id = _generate_donation_tx_id()
    order_info = create_donation_gateway_order(
        amount_inr=amount,
        receipt_id=tx_id,
        notes={"department_code": department.code, "department_name": department.name},
    )

    donation = Donation.objects.create(
        transaction_id=tx_id,
        department=department,
        donor_user=donor_user if (donor_user and donor_user.is_authenticated) else None,
        donor_name=donor_name.strip(),
        donor_email=donor_email.strip(),
        donor_phone=(donor_phone or "").strip(),
        amount=amount,
        currency="INR",
        gateway_provider=order_info["provider"],
        gateway_order_id=order_info["order_id"],
        idempotency_key=idem,
        status=Donation.Status.INITIATED,
        note=note.strip(),
    )
    return donation, order_info


def verify_and_credit_donation(
    *,
    order_id: str,
    payment_id: str,
    signature: str,
    skip_signature_check_for_webhook: bool = False,
    expected_amount_paise: int | None = None,
) -> tuple[Donation, bool, dict | None]:
    """
    Verify payment gateway signature and atomically credit ONLY the target department account.
    Idempotent: duplicate callbacks or double-verifications will never double-credit funds.
    """
    clean_payment_id = (payment_id or "").strip()
    if not clean_payment_id:
        raise ValueError("Gateway payment ID is required.")

    with transaction.atomic():
        donation = (
            Donation.objects.select_for_update()
            .select_related("department")
            .get(gateway_order_id=order_id)
        )

        # Idempotency protection: already credited
        if donation.credited_to_department and donation.status == Donation.Status.SUCCESS:
            return donation, False, None

        if donation.status == Donation.Status.FAILED and not skip_signature_check_for_webhook:
            raise ValueError("This payment order was marked failed or cancelled. Create a new order.")

        if expected_amount_paise is not None and not verify_amount_paise(
            donation.amount, expected_amount_paise
        ):
            raise ValueError("Gateway paid amount does not match donation order amount.")

        if not skip_signature_check_for_webhook:
            valid = verify_payment_signature(
                provider=donation.gateway_provider,
                order_id=order_id,
                payment_id=clean_payment_id,
                signature=signature,
            )
            if not valid:
                donation.status = Donation.Status.FAILED
                donation.save(update_fields=["status", "updated_at"])
                raise ValueError("Invalid payment gateway signature.")

        # Prevent same gateway_payment_id from crediting twice across orders
        if (
            Donation.objects.filter(gateway_payment_id=clean_payment_id)
            .exclude(id=donation.id)
            .exists()
        ):
            raise ValueError("Duplicate gateway payment ID detected.")

        account, _ = DepartmentAccount.objects.select_for_update().get_or_create(
            department=donation.department
        )
        account.total_donations_collected = (
            account.total_donations_collected + donation.amount
        ).quantize(Decimal("0.01"))
        account.available_balance = (
            account.available_balance + donation.amount
        ).quantize(Decimal("0.01"))
        account.save(
            update_fields=[
                "total_donations_collected",
                "available_balance",
                "updated_at",
            ]
        )

        DepartmentAccountTransaction.objects.create(
            account=account,
            transaction_type=DepartmentAccountTransaction.TransactionType.DONATION_CREDIT,
            amount=donation.amount,
            balance_after=account.available_balance,
            reference_id=f"DEPT-CRD-{donation.transaction_id}",
            description=(
                f"Verified donation from {donation.donor_name} "
                f"(Gateway Payment: {payment_id})."
            ),
            metadata={
                "donation_id": donation.id,
                "transaction_id": donation.transaction_id,
                "gateway_order_id": order_id,
                "gateway_payment_id": payment_id,
            },
        )

        donation.gateway_payment_id = payment_id
        donation.gateway_signature = signature or "WEBHOOK_VERIFIED"
        donation.status = Donation.Status.SUCCESS
        donation.credited_to_department = True
        donation.verified_at = timezone.now()
        donation.receipt_number = f"RCPT-{donation.transaction_id}"
        donation.save(
            update_fields=[
                "gateway_payment_id",
                "gateway_signature",
                "status",
                "credited_to_department",
                "verified_at",
                "receipt_number",
                "updated_at",
            ]
        )

    # Check threshold distribution right after committing/inside a dedicated atomic step
    dist_result = evaluate_department_threshold(
        donation.department_id,
        trigger_source="AUTO_THRESHOLD",
    )
    send_donation_confirmation_email(donation)
    return donation, True, dist_result


@transaction.atomic
def refund_donation_from_webhook(
    *,
    order_id: str | None = None,
    payment_id: str | None = None,
    refund_amount_paise: int | None = None,
    reason: str = "",
) -> tuple[Donation, str]:
    """
    Idempotently handle gateway payment.refunded / refund.processed webhooks.
    Debits DepartmentAccount via DONATION_REFUND_DEBIT if available funds allow,
    or flags an auditable discrepancy without forcing negative balances.
    """
    qs = Donation.objects.select_for_update().select_related("department")
    if payment_id:
        donation = qs.filter(gateway_payment_id=payment_id).first()
    else:
        donation = None
    if not donation and order_id:
        donation = qs.filter(gateway_order_id=order_id).first()
    if not donation:
        raise Donation.DoesNotExist("Donation matching refund webhook was not found.")

    if donation.status == Donation.Status.REFUNDED:
        return donation, "ALREADY_REFUNDED"

    if not donation.credited_to_department:
        donation.status = Donation.Status.FAILED
        donation.save(update_fields=["status", "updated_at"])
        return donation, "MARKED_FAILED_UNCREDITED"

    refund_amt = (
        (Decimal(int(refund_amount_paise)) / Decimal("100")).quantize(Decimal("0.01"))
        if refund_amount_paise is not None
        else donation.amount
    )
    if refund_amt <= Decimal("0.00") or refund_amt > donation.amount:
        raise ValueError("Invalid refund amount exceeding original donation.")

    account = DepartmentAccount.objects.select_for_update().get(department=donation.department)
    if account.available_balance >= refund_amt:
        account.available_balance = (account.available_balance - refund_amt).quantize(Decimal("0.01"))
        account.save(update_fields=["available_balance", "updated_at"])
        DepartmentAccountTransaction.objects.create(
            account=account,
            transaction_type=DepartmentAccountTransaction.TransactionType.DONATION_REFUND_DEBIT,
            amount=refund_amt,
            balance_after=account.available_balance,
            reference_id=f"DEPT-RFD-{donation.transaction_id}",
            description=f"Gateway refund processed for {donation.transaction_id} ({reason or 'webhook'}).",
            metadata={"donation_id": donation.id, "payment_id": donation.gateway_payment_id},
        )
        donation.status = Donation.Status.REFUNDED
        donation.save(update_fields=["status", "updated_at"])
        AdminAuditLog.objects.create(
            action="DONATION_REFUNDED",
            target_type="Donation",
            target_id=donation.transaction_id,
            details={"amount": str(refund_amt), "department": donation.department.code},
        )
        return donation, "REFUNDED_DEBITED"

    # Available funds were already distributed; record an auditable discrepancy alert cleanly
    AdminAuditLog.objects.create(
        action="DONATION_REFUND_DISCREPANCY",
        target_type="Donation",
        target_id=donation.transaction_id,
        details={
            "refund_amount": str(refund_amt),
            "available_balance": str(account.available_balance),
            "department": donation.department.code,
        },
    )
    for admin_u in CustomUser.objects.filter(role=CustomUser.Role.ADMIN, is_active=True):
        Notification.objects.create(
            recipient=admin_u,
            notification_type=Notification.NotificationType.SYSTEM,
            title=f"Donation Refund Discrepancy: {donation.transaction_id}",
            message=(
                f"Gateway refunded INR {refund_amt} for {donation.department.name}, "
                f"but only INR {account.available_balance} remains available for offset."
            ),
        )
    return donation, "REQUIRES_ADMIN_RECONCILIATION"


@transaction.atomic
def mark_donation_failed(*, order_id: str, reason: str = "") -> Donation:
    """Mark an uncredited donation order as FAILED cleanly when cancelled or gateway fails."""
    donation = Donation.objects.select_for_update().get(gateway_order_id=order_id)
    if donation.credited_to_department and donation.status == Donation.Status.SUCCESS:
        raise ValueError("Cannot mark an already verified & credited donation as failed.")
    donation.status = Donation.Status.FAILED
    if reason:
        suffix = f" [Failure: {reason.strip()[:160]}]"
        donation.note = f"{donation.note}{suffix}".strip()
    donation.save(update_fields=["status", "note", "updated_at"])
    return donation
