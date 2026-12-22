import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { KeyRound, ShieldCheck } from "lucide-react";
import { ErrorBanner } from "../components/LoadingState";
import { getApiErrorMessage } from "../services/api";
import { authApi } from "../services/civicService";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get("token") || "";
  const [step, setStep] = useState(initialToken ? "reset" : "request");
  const [identifier, setIdentifier] = useState("");
  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const handleRequestToken = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await authApi.forgotPassword({ identifier });
      if (res.reset_token) {
        setToken(res.reset_token);
        setStep("reset");
        setMessage("Reset token generated. Enter your new password below.");
      } else {
        setMessage(res.detail);
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await authApi.resetPassword({
        token,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setMessage(res.detail);
      setStep("done");
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-civic-navy text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold text-civic-navy">CivicPulse 2.0</span>
        </Link>

        <h1 className="mt-6 flex items-center gap-2 text-xl font-bold text-slate-900">
          <KeyRound className="h-5 w-5 text-civic-blue" />
          {step === "reset" ? "Set Your New Password" : "Reset Account Password"}
        </h1>

        <div className="mt-4">
          <ErrorBanner message={error} />
          {message && (
            <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
              {message}
            </div>
          )}
        </div>

        {step === "request" && (
          <form onSubmit={handleRequestToken} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600">
                Worker ID, Username, or Email
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g. WRK-ROADS-0001 or worker@civicpulse.in"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-civic-navy px-4 py-2.5 text-sm font-semibold text-white"
            >
              {busy ? "Generating Token..." : "Request Password Reset"}
            </button>
          </form>
        )}

        {step === "reset" && (
          <form onSubmit={handleResetPassword} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600">
                Verification Token
              </label>
              <input
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600">
                New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-civic-blue px-4 py-2.5 text-sm font-semibold text-white"
            >
              {busy ? "Updating Password..." : "Save New Password"}
            </button>
          </form>
        )}

        {step === "done" && (
          <div className="mt-5 flex flex-col gap-2">
            <Link
              to="/worker/login"
              className="rounded-lg bg-civic-navy px-4 py-2.5 text-center text-sm font-semibold text-white"
            >
              Sign In to Worker Portal
            </Link>
            <Link
              to="/login"
              className="rounded-lg border border-slate-300 px-4 py-2 text-center text-xs font-semibold text-slate-700"
            >
              Citizen / Authority Login
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
