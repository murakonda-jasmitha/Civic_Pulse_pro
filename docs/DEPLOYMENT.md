# CivicPulse 2.0 — Production Deployment Guide

This guide covers deploying CivicPulse 2.0 on **Render (Django + Gunicorn + Scheduled Cron Jobs)**, **Vercel (React + Vite)**, and **TiDB Cloud (MySQL-compatible serverless/dedicated DB)** with **Razorpay / RazorpayX** and **SMTP Email**.

---

## 1. Required Environment Variables

### Backend (`backend/.env` or Render Environment)

| Variable | Purpose | Example / Notes |
|----------|---------|-----------------|
| `DJANGO_SETTINGS_MODULE` | Production Django config | `config.settings.prod` |
| `SECRET_KEY` | Django cryptographic secret | 50+ char random string |
| `DEBUG` | Disable debug tracebacks | `False` |
| `ALLOWED_HOSTS` | Accepted hostnames | `civicpulse-api.onrender.com` |
| `DB_ENGINE` | TiDB backend adapter | `tidb` |
| `DB_SSL` | Enforce TLS to TiDB Cloud | `true` |
| `DB_HOST` | TiDB Cloud endpoint | `gateway01.<region>.prod.aws.tidbcloud.com` |
| `DB_PORT` | TiDB port | `4000` |
| `DB_NAME` | Database name | `civicpulse_db` |
| `DB_USER` | TiDB database username | `<cluster_prefix>.root` or app user |
| `DB_PASSWORD` | TiDB database password | `<strong-password>` |
| `CORS_ALLOWED_ORIGINS` | Allowed frontend origins | `https://civicpulse.vercel.app` |
| `CSRF_TRUSTED_ORIGINS` | Trusted HTTPS origins | `https://civicpulse.vercel.app,https://civicpulse-api.onrender.com` |
| `FRONTEND_URL` | Base URL for email links | `https://civicpulse.vercel.app` |
| `BANK_ENCRYPTION_KEY` | Fernet key source for bank numbers | Strong 32+ char random secret |
| `RAZORPAY_KEY_ID` | Razorpay Test (`rzp_test_...`) or Live key | Never commit to Git |
| `RAZORPAY_KEY_SECRET` | Razorpay API secret | Backend only |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook HMAC verification secret | Configured per Razorpay webhook |
| `RAZORPAYX_ACCOUNT_NUMBER` | RazorpayX virtual payout account | Required for live/test RazorpayX payouts |
| `EMAIL_HOST` | SMTP relay host | e.g. `smtp.gmail.com` / `smtp.resend.com` |
| `EMAIL_PORT` | SMTP port | `587` (TLS) or `465` (SSL) |
| `EMAIL_USE_TLS` | Enable STARTTLS | `True` |
| `EMAIL_USE_SSL` | Enable implicit SSL | `False` |
| `EMAIL_TIMEOUT` | Socket timeout (seconds) | `10` |
| `EMAIL_HOST_USER` | SMTP login user | `<smtp-user>` |
| `EMAIL_HOST_PASSWORD` | SMTP password / app key | `<smtp-password>` |
| `DEFAULT_FROM_EMAIL` | Sender address | `CivicPulse <noreply@yourdomain.gov.in>` |
| `SERVE_MEDIA` | Serve `/media/` when using Render disk | `False` (set `True` with mounted disk) |
| `GEMINI_API_KEY` | Optional complaint classification AI | Leave blank for rule-based fallback |

### Frontend (`frontend/.env` or Vercel Environment)

| Variable | Purpose | Example |
|----------|---------|---------|
| `VITE_API_BASE_URL` | Backend REST API root | `https://civicpulse-api.onrender.com/api` |
| `VITE_MEDIA_BASE_URL` | Backend media origin | `https://civicpulse-api.onrender.com` |

---

## 2. TiDB Cloud Setup & SSL

1. Create a TiDB Cloud cluster and database `civicpulse_db` (`utf8mb4`).
2. `backend/config/settings/prod.py` uses `config.db_backends.tidb` and automatically enables TLS (`ssl={"ca": certifi.where()}`) when `DB_SSL=true` or `tidbcloud.com` is in `DB_HOST`.
3. Enable scheduled snapshots in **TiDB Cloud Console → Backup & Restore → Backup Policy** (retention >= 7 days). See [DATABASE_BACKUP_AND_RECOVERY.md](./DATABASE_BACKUP_AND_RECOVERY.md) for logical `mysqldump` backups and staging restore verification.

---

## 3. Backend Deployment (Render + Gunicorn)

A blueprint is included in [render.yaml](../render.yaml). Manual setup:

1. Connect the repository in **Render → New Web Service** with **Root Directory:** `backend`.
2. **Build Command:**
   ```bash
   pip install -r requirements.txt && python manage.py collectstatic --noinput && python manage.py migrate --noinput
   ```
3. **Start Command:**
   ```bash
   gunicorn config.wsgi:application --bind 0.0.0.0:$PORT --workers 3
   ```
4. **Health Check Path:** `/api/health/` (returns `200 {"status": "ok", "service": "CivicPulse 2.0 API", "database": "connected"}`).
5. Static files are served via `WhiteNoise` (`CompressedManifestStaticFilesStorage`). If storing local `/media/` uploads on Render, attach a persistent disk mounted at `backend/media` and set `SERVE_MEDIA=True`.

---

## 4. Frontend Deployment (Vercel)

1. Import the repository in **Vercel** with **Root Directory:** `frontend`.
2. **Framework Preset:** Vite.
3. **Build Command:** `npm run build` | **Output Directory:** `dist`.
4. Set `VITE_API_BASE_URL` and `VITE_MEDIA_BASE_URL` to the deployed Render HTTPS domain.
5. `frontend/vercel.json` is preconfigured to rewrite all SPA routes (`/admin/login`, `/worker/login`, `/donate`, etc.) to `/index.html`.

---

## 5. Razorpay & RazorpayX Configuration & Webhooks

- **Test vs Live Mode:** Switch between Razorpay Test Mode and Live Mode purely via environment variables (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAYX_ACCOUNT_NUMBER`). Never place secrets in frontend env vars.
- **Donation Webhook Registration (Razorpay Dashboard → Developers → Webhooks → Add New Webhook):**
  - **Webhook URL:** `https://<your-backend-domain>/api/finance/donations/webhook/`
  - **Secret:** Same value as `RAZORPAY_WEBHOOK_SECRET`
  - **Active Events:** `payment.captured`, `order.paid`, `payment.failed`, `payment.refunded`, `refund.processed`
- **Payout Webhook Registration (RazorpayX Dashboard → Settings → Webhooks → Add New Webhook):**
  - **Webhook URL:** `https://<your-backend-domain>/api/finance/withdrawals/payout-webhook/`
  - **Secret:** Same value as `RAZORPAY_WEBHOOK_SECRET`
  - **Active Events:** `payout.processed`, `payout.failed`, `payout.reversed`, `payout.rejected`

---

## 6. SMTP Email Configuration

- Configure `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USE_TLS=True`, `EMAIL_TIMEOUT=10`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `DEFAULT_FROM_EMAIL`, and `FRONTEND_URL`.
- When `EMAIL_HOST` is omitted locally, Django uses `console.EmailBackend`; SMTP delivery failures are logged with warnings and never crash user signup, donation verification, or complaint updates.
- Quick SMTP verification on the server shell:
  ```bash
  cd backend
  python manage.py shell -c "from django.core.mail import send_mail; from django.conf import settings; print(send_mail('CivicPulse SMTP Test', 'Delivery OK', settings.DEFAULT_FROM_EMAIL, ['your-test-inbox@example.com']))"
  ```

---

## 7. Scheduled Management Commands (Render Cron Jobs)

Configure two Render Cron Jobs (also declared in `render.yaml`) pointing to `backend`:

1. **SLA Breach Monitor & Escalation** (`*/15 * * * *` — every 15 minutes):
   ```bash
   python manage.py check_sla
   ```
2. **Financial Ledger & Wallet Reconciliation** (`0 * * * *` — hourly, or daily at `02:00 UTC`):
   ```bash
   python manage.py reconcile_ledger
   ```

---

## 8. Migration, Verification & Rollback Checklist

### Pre-Release & Post-Deploy Verification
1. Check migrations without applying: `python manage.py migrate --check`
2. Run migrations: `python manage.py migrate --noinput`
3. Run ledger audit: `python manage.py reconcile_ledger`
4. Verify API health: `curl https://<your-backend-domain>/api/health/` -> `{"status":"ok",...,"database":"connected"}`
5. Verify SPA routes load cleanly on `https://<your-frontend-domain>/`, `/admin/login`, and `/worker/login`.

### Rollback Procedure
1. **Frontend (Vercel):** Re-promote the previous verified deployment from **Vercel → Deployments → Instant Rollback**.
2. **Backend (Render):** Trigger **Rollback to previous deploy** in Render Web Service.
3. **Database Migrations:** Only reverse a specific app migration if strictly necessary after verifying compatibility:
   ```bash
   python manage.py migrate <app_name> <previous_migration_name>
   python manage.py reconcile_ledger
   ```
4. If schema/data corruption occurred, restore from the pre-release TiDB Cloud snapshot into a staging DB first and follow [DATABASE_BACKUP_AND_RECOVERY.md](./DATABASE_BACKUP_AND_RECOVERY.md).
