import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Eye,
  EyeSlash,
  ShieldCheck,
} from "@phosphor-icons/react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getApiErrorMessage } from "../services/api";
import { ErrorBanner } from "../components/LoadingState";
import { Button } from "../components/ui";
import { CIVIC_EASE } from "../utils/motion";

const INITIAL_FORM = {
  username: "",
  email: "",
  first_name: "",
  last_name: "",
  phone: "",
  ward: "",
  address: "",
  password: "",
  confirm_password: "",
};

export function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: "" }));
    }
  };

  const validateClientForm = () => {
    const errs = {};
    if (!form.first_name.trim()) errs.first_name = "First name is required.";
    if (!form.last_name.trim()) errs.last_name = "Last name is required.";
    if (!form.username.trim()) errs.username = "Username is required.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errs.email = "Enter a valid email address.";
    }
    if (form.password.length < 8) {
      errs.password = "Password must be at least 8 characters.";
    }
    if (form.password !== form.confirm_password) {
      errs.confirm_password = "Passwords do not match.";
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!validateClientForm()) {
      setError("Please review the highlighted fields before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      await register({
        ...form,
        username: form.username.trim(),
        email: form.email.trim(),
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        phone: form.phone.trim(),
        ward: form.ward.trim(),
        address: form.address.trim(),
      });
      toast.success("Citizen account created. Welcome to CivicPulse 2.0.", "Account ready");
      navigate("/citizen/dashboard", { replace: true });
    } catch (err) {
      const msg = getApiErrorMessage(err, "Registration failed. Please check your details.");
      setError(msg);
      toast.error(msg, "Registration failed");
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = (name) =>
    `mt-1 w-full rounded-lg border bg-white px-3 py-2 body-6 text-slate-900 transition duration-hover ease-civic focus:outline-none focus:ring-2 ${
      fieldErrors[name]
        ? "border-red-400 focus:border-red-500 focus:ring-red-100"
        : "border-slate-300 focus:border-civic-blue focus:ring-blue-100"
    }`;

  return (
    <div className="min-h-screen bg-civic-canvas text-slate-900">
      <div className="mx-auto grid min-h-screen max-w-7xl items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:px-8">
        {/* Left Informational Column */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: CIVIC_EASE }}
          className="hidden flex-col justify-between rounded-3xl border border-civic-navy bg-civic-navy p-8 text-white shadow-floating lg:col-span-5 lg:flex lg:min-h-[680px]"
        >
          <div>
            <Link to="/" className="inline-flex items-center gap-3 rounded-lg civic-focus">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-civic-navy">
                <ShieldCheck className="h-5 w-5" weight="fill" />
              </div>
              <div>
                <span className="title-3 block font-semibold text-white">CivicPulse 2.0</span>
                <span className="caption-5 block text-slate-300">
                  Citizen accountability portal
                </span>
              </div>
            </Link>

            <h1 className="heading-3 mt-12 text-white">
              Join neighborhood civic reporting and verification.
            </h1>
            <p className="body-3 mt-4 text-slate-300">
              Citizen registration grants immediate access to submit geo tagged complaints,
              link nearby duplicates, and verify municipal work.
            </p>
          </div>

          <div className="space-y-3 rounded-2xl border border-white/15 bg-white/5 p-4">
            <p className="caption-3 uppercase tracking-wide text-blue-200">
              Citizen capabilities
            </p>
            {[
              "Submit location pinned reports with photo evidence",
              "Receive AI assisted category and department suggestions",
              "Verify nearby unresolved complaints in your ward",
              "Confirm resolution or reopen disputed tickets",
            ].map((item) => (
              <div key={item} className="flex items-start gap-2 caption-2 text-slate-200">
                <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" weight="fill" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Right Registration Form */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.08, ease: CIVIC_EASE }}
          className="mx-auto w-full max-w-2xl lg:col-span-7"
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
              Citizen registration
            </h2>
            <p className="body-6 mt-1 text-slate-600">
              Report civic issues, verify neighborhood complaints, and confirm resolutions.
            </p>

            {error && (
              <div className="mt-4">
                <ErrorBanner message={error} />
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="reg-first-name"
                  className="caption-3 block uppercase text-slate-600"
                >
                  First name
                </label>
                <input
                  id="reg-first-name"
                  type="text"
                  required
                  value={form.first_name}
                  onChange={(e) => updateField("first_name", e.target.value)}
                  className={inputClass("first_name")}
                />
                {fieldErrors.first_name && (
                  <p className="caption-5 mt-1 text-red-600">{fieldErrors.first_name}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-last-name"
                  className="caption-3 block uppercase text-slate-600"
                >
                  Last name
                </label>
                <input
                  id="reg-last-name"
                  type="text"
                  required
                  value={form.last_name}
                  onChange={(e) => updateField("last_name", e.target.value)}
                  className={inputClass("last_name")}
                />
                {fieldErrors.last_name && (
                  <p className="caption-5 mt-1 text-red-600">{fieldErrors.last_name}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-username"
                  className="caption-3 block uppercase text-slate-600"
                >
                  Username
                </label>
                <input
                  id="reg-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={form.username}
                  onChange={(e) => updateField("username", e.target.value)}
                  className={inputClass("username")}
                />
                {fieldErrors.username && (
                  <p className="caption-5 mt-1 text-red-600">{fieldErrors.username}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="caption-3 block uppercase text-slate-600"
                >
                  Email address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  className={inputClass("email")}
                />
                {fieldErrors.email && (
                  <p className="caption-5 mt-1 text-red-600">{fieldErrors.email}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-phone"
                  className="caption-3 block uppercase text-slate-600"
                >
                  Phone
                </label>
                <input
                  id="reg-phone"
                  type="text"
                  value={form.phone}
                  onChange={(e) => updateField("phone", e.target.value)}
                  placeholder="+91 9876543210"
                  className={inputClass("phone")}
                />
              </div>

              <div>
                <label
                  htmlFor="reg-ward"
                  className="caption-3 block uppercase text-slate-600"
                >
                  Ward or zone
                </label>
                <input
                  id="reg-ward"
                  type="text"
                  value={form.ward}
                  onChange={(e) => updateField("ward", e.target.value)}
                  placeholder="Ward 12, Indiranagar"
                  className={inputClass("ward")}
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="reg-address"
                  className="caption-3 block uppercase text-slate-600"
                >
                  Address
                </label>
                <input
                  id="reg-address"
                  type="text"
                  value={form.address}
                  onChange={(e) => updateField("address", e.target.value)}
                  placeholder="Street, crossroad, or neighborhood landmark"
                  className={inputClass("address")}
                />
              </div>

              <div>
                <label
                  htmlFor="reg-password"
                  className="caption-3 block uppercase text-slate-600"
                >
                  Password
                </label>
                <div className="relative mt-1">
                  <input
                    id="reg-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(e) => updateField("password", e.target.value)}
                    placeholder="Minimum 8 characters"
                    className={`w-full rounded-lg border bg-white py-2 pl-3 pr-10 body-6 text-slate-900 transition duration-hover ease-civic focus:outline-none focus:ring-2 ${
                      fieldErrors.password
                        ? "border-red-400 focus:border-red-500 focus:ring-red-100"
                        : "border-slate-300 focus:border-civic-blue focus:ring-blue-100"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 civic-focus"
                  >
                    {showPassword ? (
                      <EyeSlash className="h-4 w-4" weight="bold" />
                    ) : (
                      <Eye className="h-4 w-4" weight="bold" />
                    )}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="caption-5 mt-1 text-red-600">{fieldErrors.password}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-confirm-password"
                  className="caption-3 block uppercase text-slate-600"
                >
                  Confirm password
                </label>
                <div className="relative mt-1">
                  <input
                    id="reg-confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={form.confirm_password}
                    onChange={(e) => updateField("confirm_password", e.target.value)}
                    placeholder="Re enter your password"
                    className={`w-full rounded-lg border bg-white py-2 pl-3 pr-10 body-6 text-slate-900 transition duration-hover ease-civic focus:outline-none focus:ring-2 ${
                      fieldErrors.confirm_password
                        ? "border-red-400 focus:border-red-500 focus:ring-red-100"
                        : "border-slate-300 focus:border-civic-blue focus:ring-blue-100"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    aria-label={
                      showConfirmPassword
                        ? "Hide confirmation password"
                        : "Show confirmation password"
                    }
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 civic-focus"
                  >
                    {showConfirmPassword ? (
                      <EyeSlash className="h-4 w-4" weight="bold" />
                    ) : (
                      <Eye className="h-4 w-4" weight="bold" />
                    )}
                  </button>
                </div>
                {fieldErrors.confirm_password && (
                  <p className="caption-5 mt-1 text-red-600">
                    {fieldErrors.confirm_password}
                  </p>
                )}
              </div>

              <div className="pt-2 sm:col-span-2">
                <Button
                  type="submit"
                  variant="accent"
                  size="md"
                  loading={submitting}
                  iconRight={ArrowRight}
                  className="w-full"
                >
                  {submitting ? "Creating account" : "Register as citizen"}
                </Button>
              </div>
            </form>

            <p className="body-6 mt-6 text-center text-slate-600">
              Already registered?{" "}
              <Link
                to="/login"
                className="body-4 text-civic-blue hover:underline civic-focus rounded"
              >
                Sign in
              </Link>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
