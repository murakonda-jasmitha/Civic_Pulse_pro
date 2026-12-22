# CivicPulse 2.0 Deployment Guide

## 1. Database Setup (Managed MySQL 8.0)

Create a UTF-8 MB4 database and dedicated user:

```sql
CREATE DATABASE civicpulse_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'civicpulse_user'@'%' IDENTIFIED BY '<STRONG_PASSWORD>';
GRANT ALL PRIVILEGES ON civicpulse_db.* TO 'civicpulse_user'@'%';
FLUSH PRIVILEGES;
```

## 2. Backend Deployment (Render / Python WSGI Host)

1. Root Directory: `backend`
2. Build Command:
   ```bash
   pip install -r requirements.txt && python manage.py collectstatic --noinput && python manage.py migrate
   ```
3. Start Command:
   ```bash
   gunicorn config.wsgi:application --bind 0.0.0.0:$PORT --workers 3
   ```
4. Required Environment Variables:
   - `DJANGO_SETTINGS_MODULE=config.settings.prod`
   - `SECRET_KEY=<strong-random-50-char-secret>`
   - `DEBUG=False`
   - `ALLOWED_HOSTS=your-backend.onrender.com`
   - `DB_ENGINE=tidb`
   - `DB_SSL=true`
   - `DB_NAME=civicpulse_db`
   - `DB_USER=<TIDB_USER>`
   - `DB_PASSWORD=<STRONG_PASSWORD>`
   - `DB_HOST=<tidb-cloud-host>`
   - `DB_PORT=4000`
   - `CORS_ALLOWED_ORIGINS=https://your-frontend.vercel.app`
   - `FRONTEND_URL=https://your-frontend.vercel.app`
   - `BANK_ENCRYPTION_KEY=<strong-32+-byte-secret>`
   - `RAZORPAY_KEY_ID=<rzp_live_or_test_key>`
   - `RAZORPAY_KEY_SECRET=<razorpay_secret>`
   - `RAZORPAY_WEBHOOK_SECRET=<razorpay_webhook_secret>`
   - `RAZORPAYX_ACCOUNT_NUMBER=<razorpayx_virtual_account>`
   - `EMAIL_HOST=<smtp-relay-host>`
   - `EMAIL_PORT=587`
   - `EMAIL_USE_TLS=True`
   - `EMAIL_HOST_USER=<smtp-user>`
   - `EMAIL_HOST_PASSWORD=<smtp-password>`
   - `DEFAULT_FROM_EMAIL=CivicPulse <noreply@your-domain.gov.in>`
   - `GEMINI_API_KEY=<optional-gemini-api-key>`
5. Payment & Payout Webhook URLs (configure in Razorpay / RazorpayX Dashboard):
   - Donation Webhook URL: `https://your-backend.onrender.com/api/finance/donations/webhook/` (`payment.captured`, `order.paid`, `payment.failed`)
   - Payout Webhook URL: `https://your-backend.onrender.com/api/finance/withdrawals/payout-webhook/` (`payout.processed`, `payout.failed`, `payout.reversed`, `payout.rejected`)
6. Scheduled SLA & Ledger Reconciliation Jobs:
   ```bash
   python manage.py check_sla
   python manage.py reconcile_ledger
   ```
7. Health Check URL: `GET /api/health/` (returns `{"status": "ok", "database": "connected"}`).
8. Database Backup & Recovery: See [DATABASE_BACKUP_AND_RECOVERY.md](./DATABASE_BACKUP_AND_RECOVERY.md).

## 3. Frontend Deployment (Vercel)

1. Root Directory: `frontend`
2. Build Command: `npm run build`
3. Output Directory: `dist`
4. Environment Variables:
   - `VITE_API_BASE_URL=https://your-backend.onrender.com/api`
   - `VITE_MEDIA_BASE_URL=https://your-backend.onrender.com`
5. `frontend/vercel.json` is preconfigured for client-side React Router SPA rewrites.
