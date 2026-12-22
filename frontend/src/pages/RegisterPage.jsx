import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../services/api";
import { ErrorBanner } from "../components/LoadingState";

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    username: "",
    email: "",
    first_name: "",
    last_name: "",
    phone: "",
    ward: "",
    address: "",
    password: "",
    confirm_password: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const updateField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.password !== form.confirm_password) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      await register(form);
      navigate("/citizen/dashboard", { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Registration failed. Please check your details."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-civic-navy text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold text-civic-navy">CivicPulse 2.0</span>
        </Link>

        <h1 className="mt-5 text-2xl font-bold text-slate-900">Citizen Registration</h1>
        <p className="mt-1 text-sm text-slate-600">
          Report civic issues, verify neighborhood complaints, and confirm resolutions.
        </p>

        <div className="mt-4">
          <ErrorBanner message={error} />
        </div>

        <form onSubmit={handleSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600">First Name</label>
            <input
              type="text"
              required
              value={form.first_name}
              onChange={(e) => updateField("first_name", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-civic-blue focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600">Last Name</label>
            <input
              type="text"
              required
              value={form.last_name}
              onChange={(e) => updateField("last_name", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-civic-blue focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600">Username</label>
            <input
              type="text"
              required
              value={form.username}
              onChange={(e) => updateField("username", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-civic-blue focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600">Email</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => updateField("email", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-civic-blue focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600">Phone</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => updateField("phone", e.target.value)}
              placeholder="+91-9876543210"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-civic-blue focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600">Ward / Zone</label>
            <input
              type="text"
              value={form.ward}
              onChange={(e) => updateField("ward", e.target.value)}
              placeholder="e.g. Ward 12 - Indiranagar"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-civic-blue focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold uppercase text-slate-600">Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => updateField("address", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-civic-blue focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600">Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => updateField("password", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-civic-blue focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600">Confirm Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={form.confirm_password}
              onChange={(e) => updateField("confirm_password", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-civic-blue focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2 pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-civic-blue px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting ? "Creating Account..." : "Register as Citizen"}
            </button>
          </div>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          Already registered?{" "}
          <Link to="/login" className="font-semibold text-civic-blue hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
