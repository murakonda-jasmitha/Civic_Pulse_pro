import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { ErrorBanner } from "../components/LoadingState";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../services/api";

export function AdminLoginPage() {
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
      await login({ identifier, password, expected_role: "ADMIN" });
      navigate("/admin/dashboard", { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Administrator authentication failed."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-civic-navy text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <span className="text-lg font-bold text-civic-navy">CivicPulse 2.0</span>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-civic-blue">
              Administrator Portal
            </p>
          </div>
        </Link>

        <h1 className="mt-6 text-2xl font-bold text-slate-900">Admin Sign In</h1>
        <p className="mt-1 text-sm text-slate-600">
          Restricted to authorized CivicPulse municipal administrators.
        </p>

        <div className="mt-4">
          <ErrorBanner message={error} />
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Admin Username or Email
            </label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="admin_civic"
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
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-civic-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {submitting ? "Verifying Admin..." : "Sign In to Admin Portal"}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between text-xs text-slate-600">
          <Link to="/forgot-password" className="text-civic-blue hover:underline">
            Forgot Password?
          </Link>
          <Link to="/worker/login" className="font-semibold text-slate-700 hover:underline">
            Worker Portal Login →
          </Link>
        </div>
      </div>
    </div>
  );
}
