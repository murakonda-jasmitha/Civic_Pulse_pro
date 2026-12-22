import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { HardHat } from "lucide-react";
import { ErrorBanner } from "../components/LoadingState";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../services/api";

export function WorkerLoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login({ identifier, password, expected_role: "WORKER" });
      navigate("/worker/dashboard", { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Worker sign in failed. Verify your Worker ID/email and password."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
            <HardHat className="h-5 w-5" />
          </div>
          <div>
            <span className="text-lg font-bold text-civic-navy">CivicPulse Workers Portal</span>
            <p className="text-[11px] text-slate-500">Digital Wallet &amp; Payout Access</p>
          </div>
        </Link>

        <h1 className="mt-6 text-2xl font-bold text-slate-900">Worker Sign In</h1>
        <p className="mt-1 text-sm text-slate-600">
          Log in using your generated Worker ID (e.g. <code>WRK-ROADS-0001</code>) or registered email.
        </p>

        <div className="mt-4">
          <ErrorBanner message={error} />
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Worker ID or Registered Email
            </label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="WRK-ROADS-0001 or worker@civicpulse.in"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {submitting ? "Signing in..." : "Login to Worker Portal"}
          </button>
        </form>

        <div className="mt-4 flex items-center justify-between text-xs">
          <Link to="/forgot-password" className="font-medium text-civic-blue hover:underline">
            Forgot / Set Password?
          </Link>
          <Link to="/login" className="text-slate-500 hover:underline">
            Citizen / Admin Login →
          </Link>
        </div>

        <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
          <p className="font-semibold text-slate-800">Seeded Worker Account</p>
          <p className="mt-1">
            Worker ID: <code>WRK-ROADS-0001</code> · Password: <code>Worker@2026</code>
          </p>
        </div>
      </div>
    </div>
  );
}
