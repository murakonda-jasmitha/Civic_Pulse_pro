# CivicPulse 2.0 — Production Configuration Checklist

Use this checklist before activating external services (Razorpay Test, RazorpayX, SMTP Relay, Render, Vercel, TiDB Cloud Backups). **Never paste secret values into Git or chat.**

---

## 1. Local & Repository Secret Hygiene
- [x] `backend/.env` and `frontend/.env` are excluded via root `.gitignore` (`git check-ignore -v backend/.env frontend/.env`).
- [x] Frontend code and `frontend/.env.example` expose ONLY `VITE_API_BASE_URL` and `VITE_MEDIA_BASE_URL` (zero backend/payment secrets).
- [x] `backend/config/settings/prod.py` enforces `DEBUG=False`, `SANDBOX_RETURN_RESET_TOKEN=False`, `CORS_ALLOW_ALL_ORIGINS=False`, non-default `SECRET_KEY` (>= 32 chars), non-empty `ALLOWED_HOSTS`, `DB_PASSWORD`, and separate `BANK_ENCRYPTION_KEY`.

---

## 2. Mode Separation (Sandbox vs Test vs Live)
- [ ] **Local Sandbox (`PAYMENT_MODE=SANDBOX`):** No Razorpay keys needed (`gateway_provider=SANDBOX_HMAC`, `payout_provider=SANDBOX_PAYOUT`).
- [ ] **Razorpay Test Mode (`PAYMENT_MODE=TEST`, `ALLOW_LIVE_PAYMENTS=False`):**
  - `RAZORPAY_KEY_ID=rzp_test_...`
  - `RAZORPAY_KEY_SECRET=...`
  - `RAZORPAY_WEBHOOK_SECRET=...`
  - `RAZORPAYX_ACCOUNT_NUMBER=...` (optional for RazorpayX test payout verification)
- [ ] **Live Financial Mode (Blocked by default unless explicitly approved):**
  - Requires `PAYMENT_MODE=LIVE` **AND** `ALLOW_LIVE_PAYMENTS=True` **AND** `rzp_live_...` credentials + webhook secret. Unapproved `rzp_live_` keys raise `ImproperlyConfigured` / `ValueError`.

---

## 3. Manual Steps Required Before Phase 2–6 Activation

1. **Configure Test Payment Credentials locally (in `backend/.env`, never Git) or in Render:**
   - Set `PAYMENT_MODE=TEST`, `ALLOW_LIVE_PAYMENTS=False`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and (if RazorpayX enabled) `RAZORPAYX_ACCOUNT_NUMBER`.
2. **Configure SMTP Relay (in `backend/.env` or Render):**
   - Set `EMAIL_HOST`, `EMAIL_PORT=587`, `EMAIL_USE_TLS=True`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `DEFAULT_FROM_EMAIL`, `FRONTEND_URL`, plus authorize a safe test recipient email address.
3. **Provision Cloud Services:**
   - **Render:** Create Web Service (`civicpulse-backend`) + Cron Jobs (`civicpulse-sla-monitor`, `civicpulse-ledger-reconcile`) from `render.yaml` and enter secrets in Render Environment.
   - **Vercel:** Deploy `frontend/` with `VITE_API_BASE_URL=https://<render-app>.onrender.com/api` and `VITE_MEDIA_BASE_URL=https://<render-app>.onrender.com`.
   - **Razorpay / RazorpayX Dashboards:** Register `https://<render-app>.onrender.com/api/finance/donations/webhook/` and `/api/finance/withdrawals/payout-webhook/` using `RAZORPAY_WEBHOOK_SECRET`.
   - **TiDB Cloud Console:** Enable scheduled automated snapshots (`>= 7 days` retention) under **Backup & Restore**.
