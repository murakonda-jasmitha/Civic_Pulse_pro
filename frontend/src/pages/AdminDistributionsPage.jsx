import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, HandCoins, Play } from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Pagination } from "../components/Pagination";
import { getApiErrorMessage } from "../services/api";
import { financeApi } from "../services/civicService";
import { FINANCE_STATUS_META, formatDateTime, formatINR } from "../utils/formatters";

export function AdminDistributionsPage() {
  const [departments, setDepartments] = useState([]);
  const [batchesData, setBatchesData] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [depts, batches] = await Promise.all([
        financeApi.listDepartmentFunds(),
        financeApi.listDistributions({ page }),
      ]);
      setDepartments(depts);
      setBatchesData(batches);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load distribution controls."));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  const updateDeptField = (id, field, value) => {
    setDepartments((prev) =>
      prev.map((d) => (d.id === id ? { ...d, [field]: value } : d))
    );
  };

  const handleSaveThreshold = async (dept) => {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      await financeApi.updateDepartmentThreshold(dept.id, {
        distribution_threshold: dept.distribution_threshold,
        distribution_policy: dept.distribution_policy,
        auto_distribute_enabled: dept.auto_distribute_enabled,
      });
      setMsg(`Saved distribution policy for ${dept.name}.`);
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEvaluateAll = async (forceManual = false) => {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const res = await financeApi.evaluateDistributions({ force_manual: forceManual });
      const triggeredCount = (res.results || []).filter((r) => r.triggered).length;
      setMsg(`Evaluated ${res.results?.length || 0} department(s); created/executed ${triggeredCount} batch(es).`);
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleApproveBatch = async (batchId) => {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const b = await financeApi.approveDistribution(batchId);
      setMsg(`Batch ${b.batch_code} approved and credited to ${b.eligible_workers_count} worker wallet(s).`);
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDirectDistribute = async (dept) => {
    const confirmed = window.confirm(
      `Distribute threshold funds for ${dept.name}?\nAvailable: ${formatINR(dept.available_balance)}\nEligible Workers: ${dept.active_workers_count}\nEstimated Per Worker: ${formatINR(dept.estimated_per_worker)}`
    );
    if (!confirmed) return;
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const batch = await financeApi.distributeDepartmentFunds({
        department_id: dept.id,
        confirmed: true,
        idempotency_key: `dist_${dept.id}_${Date.now()}`,
      });
      setMsg(
        `Distributed ${formatINR(batch.total_allocated_amount)} (${formatINR(batch.per_worker_amount)} each to ${batch.eligible_workers_count} workers) in Batch ${batch.batch_code}.`
      );
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppLayout
      title="Threshold Configuration & Fund Distributions"
      subtitle="Configure ₹1,00,000 / ₹2,00,000 department thresholds, approve pending batches, or enable automated equal splits"
    >
      <div className="mb-5 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => handleEvaluateAll(false)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-civic-blue bg-blue-50 px-4 py-2 text-xs font-semibold text-civic-blue hover:bg-blue-100"
        >
          <Play className="h-4 w-4" />
          Check Thresholds Across Departments
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => handleEvaluateAll(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-civic-navy px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <HandCoins className="h-4 w-4" />
          Stage Manual Distribution (Available Pools)
        </button>
      </div>

      <ErrorBanner message={error} onRetry={load} />
      {msg && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {msg}
        </div>
      )}

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="space-y-6">
          {/* Threshold Config Cards */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {departments.map((d) => (
              <div
                key={d.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{d.name}</h3>
                    <p className="text-xs text-slate-500">
                      Available: <strong className="text-emerald-700">{formatINR(d.available_balance)}</strong> · {d.active_workers_count} active workers
                    </p>
                  </div>
                  {d.distribution_status === "READY_FOR_DISTRIBUTION" && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                      Ready
                    </span>
                  )}
                </div>

                {d.distribution_status === "READY_FOR_DISTRIBUTION" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDirectDistribute(d)}
                    className="w-full rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    Distribute Funds ({formatINR(d.estimated_per_worker)} / worker)
                  </button>
                )}

                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500">
                    Threshold (₹)
                  </label>
                  <input
                    type="number"
                    min="100"
                    step="100"
                    value={d.distribution_threshold}
                    onChange={(e) =>
                      updateDeptField(d.id, "distribution_threshold", e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500">
                    Policy
                  </label>
                  <select
                    value={d.distribution_policy}
                    onChange={(e) =>
                      updateDeptField(d.id, "distribution_policy", e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="EQUAL">Equal Distribution</option>
                    <option value="ADMIN_APPROVED">Admin-Approved Allocation</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(d.auto_distribute_enabled)}
                    onChange={(e) =>
                      updateDeptField(d.id, "auto_distribute_enabled", e.target.checked)
                    }
                  />
                  Auto-execute immediately on threshold
                </label>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSaveThreshold(d)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  Save {d.code} Policy
                </button>
              </div>
            ))}
          </div>

          {/* Batches Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Distribution Batches
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Batch Code</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Workers</th>
                    <th className="px-4 py-3">Per Worker</th>
                    <th className="px-4 py-3">Total / Remainder</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(batchesData?.results || []).map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-civic-navy">
                        {b.batch_code}
                      </td>
                      <td className="px-4 py-3 text-xs">{b.department_name}</td>
                      <td className="px-4 py-3 font-mono text-xs">{b.eligible_workers_count}</td>
                      <td className="px-4 py-3 font-mono text-xs">{formatINR(b.per_worker_amount)}</td>
                      <td className="px-4 py-3 font-mono text-xs">
                        <strong>{formatINR(b.total_allocated_amount)}</strong>
                        <span className="block text-[11px] text-slate-400">
                          Retained: {formatINR(b.remainder_retained)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                            FINANCE_STATUS_META[b.status] || ""
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDateTime(b.executed_at || b.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {b.status === "PENDING_APPROVAL" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleApproveBatch(b.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve &amp; Credit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={batchesData?.current_page}
              totalPages={batchesData?.total_pages}
              totalCount={batchesData?.count}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}
    </AppLayout>
  );
}
