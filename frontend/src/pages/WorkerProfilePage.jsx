import React, { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { WorkerLayout } from "../components/WorkerLayout";
import { getApiErrorMessage } from "../services/api";
import { financeApi } from "../services/civicService";

export function WorkerProfilePage() {
  const [worker, setWorker] = useState(null);
  const [form, setForm] = useState({
    full_name: "",
    mobile_number: "",
    address: "",
    upi_id: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const w = await financeApi.getMyWorkerProfile();
      setWorker(w);
      setForm({
        full_name: w.full_name || "",
        mobile_number: w.mobile_number || "",
        address: w.address || "",
        upi_id: w.upi_id || "",
      });
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load worker profile."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const updated = await financeApi.updateMyWorkerProfile(form);
      setWorker(updated);
      setSuccess("Personal profile updated successfully.");
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <WorkerLayout
      title="My Worker Profile"
      subtitle="View your municipal employment record and update permitted personal contact details"
    >
      <ErrorBanner message={error} onRetry={load} />
      {success && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {success}
        </div>
      )}

      {loading || !worker ? (
        <LoadingSpinner />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold text-slate-900">
              Official Employment Details (Read-Only)
            </h2>
            <div className="space-y-2 rounded-lg bg-slate-50 p-4 border border-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-500">Worker ID</span>
                <span className="font-mono font-bold text-civic-navy">{worker.worker_code}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Email Address</span>
                <span className="font-medium text-slate-900">{worker.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Department</span>
                <span className="font-semibold text-slate-900">
                  {worker.department_name} ({worker.department_code})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Designation</span>
                <span>{worker.designation}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Joining Date</span>
                <span>{worker.joining_date}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Employment Status</span>
                <span className="font-semibold text-emerald-700">{worker.employment_status}</span>
              </div>
            </div>

            {worker.bank_accounts?.length > 0 && (
              <div className="rounded-lg border border-slate-200 p-4 space-y-1">
                <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Protected Bank Details (Masked)
                </p>
                {worker.bank_accounts.map((b) => (
                  <p key={b.id} className="font-mono text-slate-600">
                    {b.bank_name} · {b.masked_account_number} · {b.ifsc_code}
                  </p>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
            <h2 className="text-sm font-semibold text-slate-900">
              Update Personal Contact Information
            </h2>
            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Mobile Number
                </label>
                <input
                  type="text"
                  required
                  value={form.mobile_number}
                  onChange={(e) => setForm({ ...form, mobile_number: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  UPI ID
                </label>
                <input
                  type="text"
                  placeholder="name@bank"
                  value={form.upi_id}
                  onChange={(e) => setForm({ ...form, upi_id: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Address
                </label>
                <textarea
                  rows={2}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                {saving ? "Saving..." : "Update Profile"}
              </button>
            </form>
          </div>
        </div>
      )}
    </WorkerLayout>
  );
}
