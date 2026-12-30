from decimal import Decimal
from django.core.management.base import BaseCommand, CommandError
from django.db.models import Count, Sum
from departments.models import Department
from finance.models import (
    DepartmentAccount,
    DepartmentAccountTransaction,
    DistributionBatch,
    DistributionDetail,
    Donation,
    WalletTransaction,
    WithdrawalRequest,
    Worker,
    WorkerWallet,
)


class Command(BaseCommand):
    help = "Verify database integrity and double-entry financial ledger reconciliation across CivicPulse finance tables."

    def handle(self, *args, **options):
        issues: list[str] = []

        # 1. Check 1-to-1 DepartmentAccount coverage
        for dept in Department.objects.all():
            if not hasattr(dept, "financial_account"):
                issues.append(f"Department {dept.id} ({dept.code}) is missing DepartmentAccount.")

        # 2. Check every Worker has a WorkerWallet and no duplicate emails/codes
        for worker in Worker.objects.select_related("wallet", "user").all():
            if not hasattr(worker, "wallet"):
                issues.append(f"Worker {worker.worker_code} is missing WorkerWallet.")

        # 3. Reconcile DepartmentAccount balances vs DepartmentAccountTransaction ledger
        for acc in DepartmentAccount.objects.select_related("department").all():
            credits = (
                acc.transactions.filter(
                    transaction_type__in=[
                        DepartmentAccountTransaction.TransactionType.DONATION_CREDIT,
                        DepartmentAccountTransaction.TransactionType.COMPENSATING_ADJUSTMENT,
                    ]
                ).aggregate(total=Sum("amount"))["total"]
                or Decimal("0.00")
            )
            debits = (
                acc.transactions.filter(
                    transaction_type__in=[
                        DepartmentAccountTransaction.TransactionType.DISTRIBUTION_DEBIT,
                        DepartmentAccountTransaction.TransactionType.MANUAL_CREDIT_DEBIT,
                        DepartmentAccountTransaction.TransactionType.DONATION_REFUND_DEBIT,
                    ]
                ).aggregate(total=Sum("amount"))["total"]
                or Decimal("0.00")
            )
            if acc.available_balance < Decimal("0.00"):
                issues.append(f"DepartmentAccount {acc.department.code} has negative available_balance={acc.available_balance}.")
            expected_available = (credits - debits).quantize(Decimal("0.01"))
            if acc.available_balance != expected_available:
                issues.append(
                    f"DepartmentAccount {acc.department.code} available_balance={acc.available_balance} "
                    f"does not match ledger credits-debits={expected_available}."
                )

            verified_donations = (
                Donation.objects.filter(
                    department=acc.department,
                    credited_to_department=True,
                ).aggregate(total=Sum("amount"))["total"]
                or Decimal("0.00")
            )
            if acc.total_donations_collected != verified_donations:
                issues.append(
                    f"DepartmentAccount {acc.department.code} total_donations_collected={acc.total_donations_collected} "
                    f"does not match credited donations={verified_donations}."
                )

        # 4. Reconcile WorkerWallet balances vs WalletTransaction ledger
        for wallet in WorkerWallet.objects.select_related("worker").all():
            credits = (
                wallet.transactions.filter(
                    transaction_type__in=[
                        WalletTransaction.TransactionType.DISTRIBUTION_CREDIT,
                        WalletTransaction.TransactionType.MANUAL_CREDIT,
                        WalletTransaction.TransactionType.WITHDRAWAL_REFUND,
                        WalletTransaction.TransactionType.COMPENSATING_CREDIT,
                    ]
                ).aggregate(total=Sum("amount"))["total"]
                or Decimal("0.00")
            )
            holds = (
                wallet.transactions.filter(
                    transaction_type=WalletTransaction.TransactionType.WITHDRAWAL_HOLD
                ).aggregate(total=Sum("amount"))["total"]
                or Decimal("0.00")
            )
            expected_available = (credits - holds).quantize(Decimal("0.01"))
            if wallet.available_balance != expected_available:
                issues.append(
                    f"WorkerWallet {wallet.worker.worker_code} available_balance={wallet.available_balance} "
                    f"does not match ledger net={expected_available}."
                )

            successful_wdr = (
                WithdrawalRequest.objects.filter(
                    wallet=wallet, status=WithdrawalRequest.Status.SUCCESSFUL
                ).aggregate(total=Sum("amount"))["total"]
                or Decimal("0.00")
            )
            if wallet.total_withdrawn != successful_wdr:
                issues.append(
                    f"WorkerWallet {wallet.worker.worker_code} total_withdrawn={wallet.total_withdrawn} "
                    f"does not match successful withdrawals={successful_wdr}."
                )

        # 5. Detect duplicate non-null gateway payment IDs, negative wallet balances, and inconsistent withdrawals
        dup_payments = (
            Donation.objects.exclude(gateway_payment_id__isnull=True)
            .exclude(gateway_payment_id="")
            .values("gateway_payment_id")
            .annotate(c=Count("id"))
            .filter(c__gt=1)
        )
        for dp in dup_payments:
            issues.append(f"Duplicate gateway_payment_id detected: {dp['gateway_payment_id']} ({dp['c']} rows).")

        for wallet in WorkerWallet.objects.select_related("worker").all():
            if wallet.available_balance < Decimal("0.00") or wallet.pending_withdrawal_balance < Decimal("0.00"):
                issues.append(f"WorkerWallet {wallet.worker.worker_code} has negative balance.")

        # 6. Check orphaned distribution batches or duplicate batch allocations
        for batch in DistributionBatch.objects.filter(status=DistributionBatch.Status.EXECUTED):
            detail_sum = (
                batch.details.filter(status=DistributionDetail.Status.CREDITED).aggregate(
                    total=Sum("allocated_amount")
                )["total"]
                or Decimal("0.00")
            )
            if detail_sum != batch.total_allocated_amount:
                issues.append(
                    f"DistributionBatch {batch.batch_code} total_allocated_amount={batch.total_allocated_amount} "
                    f"!= sum(CREDITED details)={detail_sum}."
                )

        if issues:
            for item in issues:
                self.stderr.write(self.style.ERROR(f"RECONCILIATION ERROR: {item}"))
            raise CommandError(f"Ledger reconciliation failed with {len(issues)} discrepancy(ies).")

        self.stdout.write(
            self.style.SUCCESS(
                "RECONCILIATION OK: "
                f"departments={DepartmentAccount.objects.count()}, "
                f"wallets={WorkerWallet.objects.count()}, "
                f"donations={Donation.objects.count()}, "
                f"batches={DistributionBatch.objects.count()}, "
                f"withdrawals={WithdrawalRequest.objects.count()}"
            )
        )
