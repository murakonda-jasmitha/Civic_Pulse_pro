# CivicPulse 2.0 — TiDB Cloud Database Backup, Verification & Recovery Guide

## 1. Schema & Ledger Integrity Verification

Before and after any release, migration, or distribution audit, verify migrations and run double-entry ledger reconciliation against TiDB Cloud:

```bash
cd backend
python manage.py showmigrations
python manage.py reconcile_ledger
```

`reconcile_ledger` asserts:
- Every active/inactive `Department` has a `DepartmentAccount` (`DECIMAL(14,2)`).
- Every `Worker` has a 1-to-1 `WorkerWallet` (`DECIMAL(14,2)`).
- `DepartmentAccount.available_balance == sum(DONATION_CREDIT + ADJUSTMENT_CREDIT) - sum(DISTRIBUTION_DEBIT + MANUAL_CREDIT_DEBIT)`.
- `DepartmentAccount.total_donations_collected == sum(Donation.amount where status='SUCCESS' and credited_to_department=True)`.
- `WorkerWallet.available_balance == sum(DISTRIBUTION_CREDIT + MANUAL_CREDIT + WITHDRAWAL_REFUND) - sum(WITHDRAWAL_HOLD)`.
- `WorkerWallet.total_withdrawn == sum(WithdrawalRequest.amount where status='SUCCESSFUL')`.
- `DistributionBatch.total_allocated_amount == sum(DistributionDetail.allocated_amount where status='CREDITED')`.

## 2. Logical Database Backup (`mysqldump` over TLS)

Never run destructive resets against TiDB Cloud. Create point-in-time logical dumps before schema migrations:

```bash
mysqldump \
  --host=<TIDB_HOST> \
  --port=4000 \
  --user=<TIDB_USER> \
  --password=<TIDB_PASSWORD> \
  --ssl-mode=VERIFY_IDENTITY \
  --ssl-ca=$(python -c "import certifi; print(certifi.where())") \
  --single-transaction \
  --routines \
  --triggers \
  civicpulse_db > backup_civicpulse_$(date +%Y%m%d_%H%M%S).sql
```

For TiDB Cloud Dedicated / Serverless clusters, also enable scheduled snapshots in the **TiDB Cloud Console → Backup & Restore → Backup Policy** (retention ≥ 7 days).

## 3. Recovery & Verification Procedure

1. Restore into an isolated staging database (`civicpulse_staging`) first:
   ```bash
   mysql --host=<TIDB_HOST> --port=4000 --user=<TIDB_USER> -p --ssl-mode=VERIFY_IDENTITY civicpulse_staging < backup_civicpulse_YYYYMMDD_HHMMSS.sql
   ```
2. Run Django schema & ledger verification against `civicpulse_staging`:
   ```bash
   DB_NAME=civicpulse_staging python manage.py migrate --check
   DB_NAME=civicpulse_staging python manage.py reconcile_ledger
   ```
3. Only swap production DNS / environment variables after `reconcile_ledger` exits with `RECONCILIATION OK`.
