import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  Globe,
  KeyRound,
  Landmark,
  Lock,
  Mail,
  Send,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { getApiErrorMessage } from "../services/api";
import { systemConfigApi } from "../services/civicService";

function StatusPill({ status }) {
  const styles = {
    CONFIGURED: "border-emerald-200 bg-emerald-50 text-emerald-700",
    MISSING: "border-amber-200 bg-amber-50 text-amber-800",
    INVALID: "border-red-200 bg-red-50 text-red-700",
  };
  return (
    <span
      className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${
        styles[status] || "border-slate-200 bg-slate-100 text-slate-700"
      }`}
    >
      {status}
    </span>
  );
}

const EMPTY_FORM = {
  payment_mode: "SANDBOX",
  razorpay_key_id: "",
  razorpay_key_secret: "",
  razorpay_webhook_secret: "",
  razorpayx_account_number: "",
  bank_encryption_key: "",
  email_host: "",
  email_port: "587",
  email_use_tls: true,
  email_host_user: "",
  email_host_password: "",
  default_from_email: "",
  frontend_url: "http://localhost:5173",
  gemini_api_key: "",
};

export function AdminSystemConfigPage() {
  const [snapshot, setSnapshot] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [testRecipient, setTestRecipient] = useState("");
  const [testingEmail, setTestingEmail] = useState(false);
  const [emailTestResult, setEmailTestResult] = useState(null);

  const [testingRzp, setTestingRzp] = useState(false);
  const [rzpTestResult, setRzpTestResult] = useState(null);

  const applySnapshotToForm = (cfg) => {
    setForm({
      payment_mode: cfg.payment?.payment_mode === "LIVE" ? "TEST" : cfg.payment?.payment_mode || "SANDBOX",
      razorpay_key_id: "",
      razorpay_key_secret: "",
      razorpay_webhook_secret: "",
      razorpayx_account_number: "",
      bank_encryption_key: "",
      email_host: cfg.email?.email_host || "",
      email_port: String(cfg.email?.email_port || 587),
      email_use_tls: Boolean(cfg.email?.email_use_tls ?? true),
      email_host_user: cfg.email?.email_host_user || "",
      email_host_password: "",
      default_from_email: cfg.email?.default_from_email || "",
      frontend_url: cfg.application?.frontend_url || "http://localhost:5173",
      gemini_api_key: "",
    });
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await systemConfigApi.getConfig();
      setSnapshot(data);
      applySnapshotToForm(data);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load system configuration."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleOpenConfirm = (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    if (
      form.payment_mode === "TEST" &&
      !snapshot?.payment?.razorpay_key_id_configured &&
      !form.razorpay_key_id.trim()
    ) {
      setError("Razorpay Test Key ID (rzp_test_...) is required to enable TEST payment mode.");
      return;
    }
    if (
      form.razorpay_key_id.trim() &&
      !form.razorpay_key_id.trim().startsWith("rzp_test_")
    ) {
      setError("Only Razorpay Test keys (rzp_test_*) may be entered via this interface.");
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmSave = async () => {
    setSaving(true);
    setError("");
    setSuccessMsg("");
    try {
      const payload = {
        confirmed: true,
        payment_mode: form.payment_mode,
        email_host: form.email_host.trim(),
        email_port: Number(form.email_port || 587),
        email_use_tls: Boolean(form.email_use_tls),
        email_host_user: form.email_host_user.trim(),
        default_from_email: form.default_from_email.trim(),
        frontend_url: form.frontend_url.trim(),
      };
      if (form.razorpay_key_id.trim()) payload.razorpay_key_id = form.razorpay_key_id.trim();
      if (form.razorpay_key_secret.trim()) payload.razorpay_key_secret = form.razorpay_key_secret.trim();
      if (form.razorpay_webhook_secret.trim()) payload.razorpay_webhook_secret = form.razorpay_webhook_secret.trim();
      if (form.razorpayx_account_number.trim()) payload.razorpayx_account_number = form.razorpayx_account_number.trim();
      if (form.bank_encryption_key.trim()) payload.bank_encryption_key = form.bank_encryption_key.trim();
      if (form.email_host_password.trim()) payload.email_host_password = form.email_host_password.trim();
      if (form.gemini_api_key.trim()) payload.gemini_api_key = form.gemini_api_key.trim();

      const res = await systemConfigApi.updateConfig(payload);
      setSnapshot(res.config);
      applySnapshotToForm(res.config);
      setConfirmOpen(false);
      setSuccessMsg(
        `Saved ${res.updated_keys.length} setting(s) (${res.updated_keys.join(", ") || "no changes"}). ` +
          (res.restart_required
            ? "Note: Sync environment variables in Render/cloud hosting and restart workers for multi-process effect."
            : "Applied to active local server and persisted to backend/.env.")
      );
    } catch (err) {
      setConfirmOpen(false);
      setError(getApiErrorMessage(err, "Failed to update system configuration."));
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (snapshot) applySnapshotToForm(snapshot);
    setError("");
    setSuccessMsg("");
  };

  const handleTestEmail = async () => {
    setTestingEmail(true);
    setError("");
    setEmailTestResult(null);
    try {
      const res = await systemConfigApi.testEmail({
        recipient_email: testRecipient.trim(),
      });
      setEmailTestResult(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "SMTP diagnostic test failed."));
    } finally {
      setTestingEmail(false);
    }
  };

  const handleTestRazorpay = async () => {
    setTestingRzp(true);
    setError("");
    setRzpTestResult(null);
    try {
      const res = await systemConfigApi.testRazorpay();
      setRzpTestResult(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Razorpay Test connection check failed."));
    } finally {
      setTestingRzp(false);
    }
  };

  return (
    <AppLayout
      title="System Configuration / Environment Settings"
      subtitle="Admin-only credential management, configuration audit, and safe SMTP / Razorpay Test diagnostics"
    >
      <ErrorBanner message={error} onRetry={load} />
      {successMsg && (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <p>{successMsg}</p>
        </div>
      )}

      {loading || !snapshot ? (
        <LoadingSpinner label="Auditing environment configuration..." />
      ) : (
        <div className="space-y-6">
          {/* Security Notice Banner */}
          <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-slate-700">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-civic-blue" />
              <div className="space-y-1">
                <p className="font-semibold text-civic-navy">
                  Secret Masking &amp; Key Protection Active
                </p>
                <p>
                  Configured secrets never return to the browser. Leave secret inputs blank to retain existing values.
                  Live payment activation and Django core security keys (<code>SECRET_KEY</code>, <code>DB_*</code>, <code>ALLOWED_HOSTS</code>) are locked to server environment variables.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleOpenConfirm} className="space-y-6">
            {/* A. Payment Configuration */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-5 w-5 text-civic-blue" />
                  <h2 className="text-base font-semibold text-slate-900">
                    A. Payment Configuration (Razorpay)
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={testingRzp}
                  onClick={handleTestRazorpay}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-civic-blue px-3 py-1.5 text-xs font-semibold text-civic-blue hover:bg-blue-50 disabled:opacity-60"
                >
                  {testingRzp ? "Testing..." : "Check Razorpay Test Connection"}
                </button>
              </div>

              {rzpTestResult && (
                <div
                  className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                    rzpTestResult.connected
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-amber-200 bg-amber-50 text-amber-900"
                  }`}
                >
                  <strong>Mode: {rzpTestResult.mode}</strong> — {rzpTestResult.detail}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Payment Mode
                  </label>
                  <select
                    value={form.payment_mode}
                    onChange={(e) => setForm({ ...form, payment_mode: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="SANDBOX">SANDBOX (Local HMAC Simulation)</option>
                    <option value="TEST">TEST (Razorpay Test Mode)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Allow Live Payments (Locked)
                  </label>
                  <div className="mt-1 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-slate-600">
                    <Lock className="h-3.5 w-3.5 text-slate-500" />
                    <span>
                      {snapshot.payment.allow_live_payments
                        ? "Enabled via server env"
                        : "Disabled (requires server env approval)"}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Razorpay Test Key ID{" "}
                    {snapshot.payment.razorpay_key_id_configured && (
                      <span className="font-mono text-emerald-700">
                        ({snapshot.payment.razorpay_key_id})
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    value={form.razorpay_key_id}
                    onChange={(e) => setForm({ ...form, razorpay_key_id: e.target.value })}
                    placeholder={
                      snapshot.payment.razorpay_key_id_configured
                        ? "Configured — enter new rzp_test_... key to update"
                        : "rzp_test_xxxxxxxxxxxxxx"
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Razorpay Key Secret{" "}
                    <span className="text-[11px] font-normal text-slate-500">
                      ({snapshot.payment.razorpay_key_secret_configured ? "Configured" : "Missing"})
                    </span>
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={form.razorpay_key_secret}
                    onChange={(e) => setForm({ ...form, razorpay_key_secret: e.target.value })}
                    placeholder={
                      snapshot.payment.razorpay_key_secret_configured
                        ? "•••••••••••• (leave blank to keep)"
                        : "Enter Razorpay test key secret"
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600">
                    Razorpay Webhook Secret{" "}
                    <span className="text-[11px] font-normal text-slate-500">
                      ({snapshot.payment.razorpay_webhook_secret_configured ? "Configured" : "Missing"})
                    </span>
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={form.razorpay_webhook_secret}
                    onChange={(e) => setForm({ ...form, razorpay_webhook_secret: e.target.value })}
                    placeholder={
                      snapshot.payment.razorpay_webhook_secret_configured
                        ? "•••••••••••• (leave blank to keep)"
                        : "Enter webhook HMAC secret registered in Razorpay dashboard"
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </section>

            {/* B. RazorpayX & C. Bank Encryption */}
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Landmark className="h-5 w-5 text-civic-blue" />
                    <h2 className="text-base font-semibold text-slate-900">
                      B. RazorpayX Configuration
                    </h2>
                  </div>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-civic-navy">
                    {snapshot.razorpayx.payout_mode}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    RazorpayX Account Number{" "}
                    {snapshot.razorpayx.razorpayx_account_number_configured && (
                      <span className="font-mono text-emerald-700">
                        ({snapshot.razorpayx.razorpayx_account_number_masked})
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    value={form.razorpayx_account_number}
                    onChange={(e) => setForm({ ...form, razorpayx_account_number: e.target.value })}
                    placeholder={
                      snapshot.razorpayx.razorpayx_account_number_configured
                        ? "Configured — enter new account number to replace"
                        : "e.g. 2323230041XXXXXX"
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Required for RazorpayX UPI/IMPS payouts. When empty, payouts operate in verified sandbox mode (`SANDBOX_PAYOUT`).
                  </p>
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-5 w-5 text-civic-blue" />
                    <h2 className="text-base font-semibold text-slate-900">
                      C. Bank Encryption Key
                    </h2>
                  </div>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-civic-navy">
                    {snapshot.bank_encryption.validation_status}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    BANK_ENCRYPTION_KEY{" "}
                    {snapshot.bank_encryption.encryption_key_locked && (
                      <span className="text-amber-700">(Protected / Locked)</span>
                    )}
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    disabled={snapshot.bank_encryption.encryption_key_locked}
                    value={form.bank_encryption_key}
                    onChange={(e) => setForm({ ...form, bank_encryption_key: e.target.value })}
                    placeholder={
                      snapshot.bank_encryption.encryption_key_locked
                        ? "Locked to preserve existing encrypted bank records"
                        : "Enter dedicated secret key (>= 32 characters)"
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-500"
                  />
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Encrypted worker bank records in DB: <strong>{snapshot.bank_encryption.existing_encrypted_accounts_count}</strong>. Existing keys are never overwritten automatically to prevent breaking decryption.
                  </p>
                </div>
              </section>
            </div>

            {/* D. Email / SMTP Configuration */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Mail className="h-5 w-5 text-civic-blue" />
                  <h2 className="text-base font-semibold text-slate-900">
                    D. SMTP Email Configuration
                  </h2>
                </div>
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-civic-navy">
                  Backend: {snapshot.email.email_backend_mode}
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">SMTP Host</label>
                  <input
                    type="text"
                    value={form.email_host}
                    onChange={(e) => setForm({ ...form, email_host: e.target.value })}
                    placeholder="e.g. smtp.gmail.com"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">SMTP Port</label>
                  <input
                    type="number"
                    min="1"
                    max="65535"
                    value={form.email_port}
                    onChange={(e) => setForm({ ...form, email_port: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.email_use_tls}
                      onChange={(e) => setForm({ ...form, email_use_tls: e.target.checked })}
                      className="rounded border-slate-300"
                    />
                    TLS Enabled (`EMAIL_USE_TLS`)
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600">SMTP Username</label>
                  <input
                    type="text"
                    value={form.email_host_user}
                    onChange={(e) => setForm({ ...form, email_host_user: e.target.value })}
                    placeholder="noreply@yourdomain.com"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    SMTP App Password{" "}
                    <span className="text-[11px] font-normal text-slate-500">
                      ({snapshot.email.email_host_password_configured ? "Configured" : "Missing"})
                    </span>
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={form.email_host_password}
                    onChange={(e) => setForm({ ...form, email_host_password: e.target.value })}
                    placeholder={
                      snapshot.email.email_host_password_configured
                        ? "•••••••••••• (leave blank to keep)"
                        : "Enter SMTP app password"
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Default From Email</label>
                  <input
                    type="text"
                    value={form.default_from_email}
                    onChange={(e) => setForm({ ...form, default_from_email: e.target.value })}
                    placeholder="CivicPulse <noreply@civicpulse.gov.in>"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Test Email Bar */}
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <input
                  type="email"
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  placeholder="Enter authorized test recipient email (or leave blank for your admin email)"
                  className="flex-1 min-w-[240px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={testingEmail}
                  onClick={handleTestEmail}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  {testingEmail ? "Sending..." : "Test Email"}
                </button>
              </div>
              {emailTestResult && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900">
                  Sent test email to <strong>{emailTestResult.recipient}</strong> via{" "}
                  <code>{emailTestResult.mode}</code> ({emailTestResult.host}:{emailTestResult.port}).
                </div>
              )}
            </section>

            {/* E. Application Configuration */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Globe className="h-5 w-5 text-civic-blue" />
                <h2 className="text-base font-semibold text-slate-900">
                  E. Application &amp; Optional Integrations
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Frontend URL (`FRONTEND_URL`)
                  </label>
                  <input
                    type="url"
                    required
                    value={form.frontend_url}
                    onChange={(e) => setForm({ ...form, frontend_url: e.target.value })}
                    placeholder="https://civicpulse.vercel.app"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Gemini API Key (Optional){" "}
                    <span className="text-[11px] font-normal text-slate-500">
                      ({snapshot.application.gemini_api_key_configured ? "Configured" : "Rule-based NLP fallback"})
                    </span>
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={form.gemini_api_key}
                    onChange={(e) => setForm({ ...form, gemini_api_key: e.target.value })}
                    placeholder={
                      snapshot.application.gemini_api_key_configured
                        ? "•••••••••••• (leave blank to keep)"
                        : "Optional — leave blank for local NLP fallback"
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
                <p>
                  <strong>Database:</strong> {snapshot.application.database_engine} · TiDB SSL:{" "}
                  {snapshot.application.tidb_ssl_active ? "Enabled" : "Off"} · Debug:{" "}
                  {snapshot.application.debug_mode ? "True (Dev)" : "False (Prod)"}
                </p>
                {(snapshot.application.restart_notes || []).map((n, idx) => (
                  <p key={idx}>• {n}</p>
                ))}
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCancel}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-civic-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  Save Changes
                </button>
              </div>
            </section>
          </form>

          {/* Environment Audit Table */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Environment Configuration Audit Matrix
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Variable</th>
                    <th className="px-4 py-3">Purpose</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(snapshot.audit_items || []).map((item) => (
                    <tr key={item.key} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono font-semibold text-civic-navy">
                        {item.key}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{item.required_for}</td>
                      <td className="px-4 py-2.5">
                        <StatusPill status={item.status} />
                      </td>
                      <td className="px-4 py-2.5 text-slate-500">{item.note || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Sensitive Settings Confirmation Modal */}
      <Modal
        open={confirmOpen}
        title="Confirm System Configuration Changes"
        onClose={() => setConfirmOpen(false)}
      >
        <div className="space-y-4 text-xs text-slate-700">
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              You are about to update sensitive system configuration settings. Existing masked secrets left blank will be preserved, and this action will be recorded in <code>AdminAuditLog</code>.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
            <p><strong>Payment Mode:</strong> {form.payment_mode}</p>
            <p><strong>SMTP Host:</strong> {form.email_host || "(Console Fallback)"}</p>
            <p><strong>Frontend URL:</strong> {form.frontend_url}</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="flex-1 rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleConfirmSave}
              className="flex-1 rounded-lg bg-civic-navy px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {saving ? "Applying..." : "Confirm & Apply Settings"}
            </button>
          </div>
        </div>
      </Modal>
    </AppLayout>
  );
}
