import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../services/api";
import { getHomeRouteForRole } from "../utils/formatters";
import { ErrorBanner } from "../components/LoadingState";

export function LoginPage() {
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
      const user = await login({ identifier, password });
      navigate(getHomeRouteForRole(user.role), { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Invalid credentials. Please try again."));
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
          <span className="text-lg font-bold text-civic-navy">CivicPulse 2.0</span>
        </Link>

        <h1 className="mt-6 text-2xl font-bold text-slate-900">Sign in to your account</h1>
        <p className="mt-1 text-sm text-slate-600">
          Access citizen, municipal authority, or administrator portals.
        </p>

        <div className="mt-4">
          <ErrorBanner message={error} />
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Username or Email
            </label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="e.g. citizen_demo or citizen@civicpulse.in"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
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
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-civic-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
          <p className="font-semibold text-slate-800">Seeded Demo Accounts</p>
          <p className="mt-1">Citizen: <code>citizen_demo</code> / <code>Citizen@2026</code></p>
          <p>Authority: <code>auth_roads</code> / <code>CivicAuth@2026</code></p>
          <p>Worker: <code>worker_roads_1</code> / <code>Worker@2026</code></p>
          <p>Admin: <code>admin_civic</code> / <code>CivicAdmin@2026</code></p>
        </div>

        <p className="mt-5 text-center text-sm text-slate-600">
          New citizen?{" "}
          <Link to="/register" className="font-semibold text-civic-blue hover:underline">
            Create an account
          </Link>
        </p>
        <div className="mt-4 flex items-center justify-center gap-4 border-t border-slate-100 pt-4 text-xs font-semibold">
          <Link to="/worker/login" className="text-emerald-700 hover:underline">
            Worker Portal Login →
          </Link>
          <span className="text-slate-300">|</span>
          <Link to="/admin/login" className="text-civic-navy hover:underline">
            Admin Portal →
          </Link>
        </div>
      </div>
    </div>
  );
}
