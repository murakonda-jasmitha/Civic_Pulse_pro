import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Eye,
  EyeSlash,
  LockKey,
  ShieldCheck,
  User,
} from "@phosphor-icons/react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getApiErrorMessage } from "../services/api";
import { getHomeRouteForRole } from "../utils/formatters";
import { ErrorBanner } from "../components/LoadingState";
import { Button } from "../components/ui";
import { CIVIC_EASE } from "../utils/motion";

const DEMO_ACCOUNTS = [
  {
    role: "Citizen",
    identifier: "citizen_demo",
    secret: "Citizen@2026",
  },
  {
    role: "Authority",
    identifier: "auth_roads",
    secret: "CivicAuth@2026",
  },
  {
    role: "Admin",
    identifier: "admin_civic",
    secret: "CivicAdmin@2026",
  },
];

export function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!identifier.trim() || !password) {
      setError("Enter both your username or email and your password.");
      return;
    }

    setSubmitting(true);
    try {
      const user = await login({ identifier: identifier.trim(), password });
      toast.success(`Signed in as ${user.full_name || user.username}.`, "Welcome back");
      navigate(getHomeRouteForRole(user.role), { replace: true });
    } catch (err) {
      const msg = getApiErrorMessage(err, "Invalid credentials. Please try again.");
      setError(msg);
      toast.error(msg, "Sign in failed");
    } finally {
      setSubmitting(false);
    }
  };

  const applyDemoAccount = (acct) => {
    setIdentifier(acct.identifier);
    setPassword(acct.secret);
    setError("");
  };

  return (
    <div className="min-h-screen bg-civic-canvas text-slate-900">
      <div className="mx-auto grid min-h-screen max-w-7xl items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:px-8">
        {/* Left Editorial Panel */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: CIVIC_EASE }}
          className="hidden flex-col justify-between rounded-3xl border border-civic-navy bg-civic-navy p-8 text-white shadow-floating lg:col-span-6 lg:flex lg:min-h-[640px]"
        >
          <div>
            <Link to="/" className="inline-flex items-center gap-3 rounded-lg civic-focus">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-civic-navy">
                <ShieldCheck className="h-5 w-5" weight="fill" />
              </div>
              <div>
                <span className="title-3 block font-semibold text-white">CivicPulse 2.0</span>
                <span className="caption-5 block text-slate-300">
                  Impact aware civic intelligence
                </span>
              </div>
            </Link>

            <h1 className="heading-3 mt-12 max-w-md text-white">
              One sign in for citizens, municipal officers, and city admins.
            </h1>
            <p className="body-3 mt-4 max-w-md text-slate-300">
              Your authenticated session routes automatically to your role workspace with
              JWT token rotation and live SLA notifications.
            </p>
          </div>

          <div className="space-y-3 rounded-2xl border border-white/15 bg-white/5 p-4">
            <p className="caption-3 uppercase tracking-wide text-blue-200">
              Role based workspaces
            </p>
            {[
              "Citizen portal: report issues, verify neighborhood hazards, confirm fixes",
              "Authority portal: manage department queues sorted by impact score",
              "Admin portal: configure SLA policies, categories, users, and city analytics",
            ].map((item) => (
              <div key={item} className="flex items-start gap-2 caption-2 text-slate-200">
                <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" weight="fill" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Right Login Form */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.08, ease: CIVIC_EASE }}
          className="mx-auto w-full max-w-md lg:col-span-6"
        >
          <div className="mb-4">
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-lg px-2 py-1 caption-4 text-slate-600 transition duration-hover ease-civic hover:text-civic-navy civic-focus"
            >
              <ArrowLeft className="h-4 w-4" weight="bold" />
              <span>Back to CivicPulse home</span>
            </Link>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-elevated sm:p-8">
            <div className="flex items-center gap-3 lg:hidden">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-civic-navy text-white">
                <ShieldCheck className="h-5 w-5" weight="fill" />
              </div>
              <span className="title-2 font-semibold text-civic-navy">CivicPulse 2.0</span>
            </div>

            <h2 className="heading-5 mt-4 text-slate-900 lg:mt-0">
              Sign in to your account
            </h2>
            <p className="body-6 mt-1 text-slate-600">
              Access citizen, municipal authority, or administrator portals.
            </p>

            {error && (
              <div className="mt-4">
                <ErrorBanner message={error} />
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="login-identifier"
                  className="caption-3 block uppercase tracking-wide text-slate-600"
                >
                  Username or email
                </label>
                <div className="relative mt-2">
                  <User
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    weight="bold"
                  />
                  <input
                    id="login-identifier"
                    type="text"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="citizen_demo or email address"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-3 body-6 text-slate-900 transition duration-hover ease-civic focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="caption-3 block uppercase tracking-wide text-slate-600"
                >
                  Password
                </label>
                <div className="relative mt-2">
                  <LockKey
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    weight="bold"
                  />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-10 body-6 text-slate-900 transition duration-hover ease-civic focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-500 transition duration-hover ease-civic hover:bg-slate-100 hover:text-slate-800 civic-focus"
                  >
                    {showPassword ? (
                      <EyeSlash className="h-4 w-4" weight="bold" />
                    ) : (
                      <Eye className="h-4 w-4" weight="bold" />
                    )}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={submitting}
                iconRight={ArrowRight}
                className="w-full"
              >
                {submitting ? "Signing in" : "Sign in"}
              </Button>
            </form>

            {/* Seeded Demo Quick Fill */}
            <div className="mt-6 rounded-xl border border-slate-200 bg-civic-subtle p-3">
              <p className="caption-3 text-slate-800">Seeded demo accounts (click to fill)</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {DEMO_ACCOUNTS.map((acct) => (
                  <button
                    key={acct.identifier}
                    type="button"
                    onClick={() => applyDemoAccount(acct)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-left transition duration-hover ease-civic hover:border-civic-blue hover:bg-civic-sky active:scale-[0.98] civic-focus"
                  >
                    <span className="caption-3 block text-civic-navy">{acct.role}</span>
                    <span className="caption-5 block font-mono text-slate-600 truncate">
                      {acct.identifier}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <p className="body-6 mt-6 text-center text-slate-600">
              New citizen?{" "}
              <Link
                to="/register"
                className="body-4 text-civic-blue hover:underline civic-focus rounded"
              >
                Create an account
              </Link>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
