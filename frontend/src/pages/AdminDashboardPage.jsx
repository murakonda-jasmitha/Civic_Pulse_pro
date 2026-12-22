import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardList,
  HandCoins,
  ShieldAlert,
  Users,
} from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { StatCard } from "../components/StatCard";
import { getApiErrorMessage } from "../services/api";
import { analyticsApi, financeApi } from "../services/civicService";
import { formatINR } from "../utils/formatters";

export function AdminDashboardPage() {
  const [data, setData] = useState(null);
  const [finData, setFinData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [distConfirmDept, setDistConfirmDept] = useState(null);
  const [distReport, setDistReport] = useState(null);
  const [distBusy, setDistBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [res, fRes] = await Promise.all([
        analyticsApi.adminDashboard(),
        financeApi.adminDashboard(),
      ]);
      setData(res);
      setFinData(fRes);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load admin dashboard."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleConfirmDistribute = async () => {
    if (!distConfirmDept) return;
    setDistBusy(true);
    setError("");
    try {
      const batch = await financeApi.distributeDepartmentFunds({
        department_id: distConfirmDept.department_id,
        confirmed: true,
        idempotency_key: `dist_${distConfirmDept.department_id}_${Date.now()}`,
      });
      setDistConfirmDept(null);
      setDistReport(batch);
      load();
    } catch (err) {
      setDistConfirmDept(null);
      setError(getApiErrorMessage(err, "Fund distribution failed."));
    } finally {
      setDistBusy(false);
    }
  };

  const summary = data?.summary || {};
  const users = data?.users_summary || {};
  const readyDepts = (finData?.ready_for_distribution_departments || []).filter(
    (d) => d.ready_for_distribution
  );

  return (
    <AppLayout
      title="City Super Administrator Dashboard"
      subtitle="City-wide civic governance, authority performance, and department fund distribution control"
    >
      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="space-y-6">
          {/* Threshold Reached — Prominent Distribute Funds Section */}
          {readyDepts.length > 0 && (
            <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50/70 p-5 shadow-sm">
              <div className="flex items-center gap-2 text-emerald-900">
                <HandCoins className="h-5 w-5 text-emerald-700" />
                <h2 className="text-base font-bold">
                  Departments Ready for Fund Distribution ({readyDepts.length})
                </h2>
              </div>
              <p className="mt-1 text-xs text-emerald-800">
                The following departments have reached their configured distribution threshold. Review allocations and confirm to credit worker wallets.
              </p>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {readyDepts.map((d) => (
                  <div
                    key={d.department_id}
                    className="rounded-xl border border-emerald-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                          Ready for Distribution
                        </span>
                        <h3 className="mt-1.5 text-base font-bold text-slate-900">
                          {d.department_name} ({d.department_code})
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDistConfirmDept(d)}
                        className="rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
                      >
                        Distribute Funds
                      </button>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs">
                      <div>
                        <span className="text-slate-500">Available Balance:</span>{" "}
                        <strong className="font-mono text-slate-900">
                          {formatINR(d.available_balance)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Threshold:</span>{" "}
                        <strong className="font-mono text-slate-900">
                          {formatINR(d.distribution_threshold)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Eligible Workers:</span>{" "}
                        <strong className="font-mono text-civic-navy">
                          {d.eligible_workers_count}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Per Worker:</span>{" "}
                        <strong className="font-mono text-emerald-700">
                          {formatINR(d.per_worker_amount)}
                        </strong>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Total City Complaints"
              value={summary.total_complaints ?? 0}
              subtitle={`${summary.open_complaints ?? 0} active · ${summary.closed_complaints ?? 0} closed`}
              icon={ClipboardList}
              tone="navy"
            />
            <StatCard
              title="Critical & Overdue"
              value={`${summary.critical_complaints ?? 0} / ${summary.overdue_complaints ?? 0}`}
              subtitle={`${summary.disputed_complaints ?? 0} disputed resolution(s)`}
              icon={AlertTriangle}
              tone="red"
            />
            <StatCard
              title="Resolution Rate"
              value={`${summary.resolution_rate_percent ?? 0}%`}
              subtitle={`Avg ${summary.average_resolution_hours ?? 0}h turnaround`}
              icon={CheckCircle2}
              tone="green"
            />
            <StatCard
              title="Registered Stakeholders"
              value={users.total_users ?? 0}
              subtitle={`${users.citizens ?? 0} citizens · ${users.authorities ?? 0} officers · ${users.departments ?? 0} depts`}
              icon={Users}
              tone="blue"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              to="/admin/workers"
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-civic-blue"
            >
              <p className="text-sm font-semibold text-civic-navy">Department Workers →</p>
              <p className="mt-1 text-xs text-slate-500">Register &amp; import workers per department</p>
            </Link>
            <Link
              to="/admin/wallet-credits"
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-civic-blue"
            >
              <p className="text-sm font-semibold text-civic-navy">Add Money to Wallet →</p>
              <p className="mt-1 text-xs text-slate-500">Manual worker credits from department funds</p>
            </Link>
            <Link
              to="/admin/distributions"
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-civic-blue"
            >
              <p className="text-sm font-semibold text-civic-navy">Fund Distributions →</p>
              <p className="mt-1 text-xs text-slate-500">Configure thresholds &amp; review batches</p>
            </Link>
            <Link
              to="/admin/withdrawals"
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-civic-blue"
            >
              <p className="text-sm font-semibold text-civic-navy">Worker Withdrawals →</p>
              <p className="mt-1 text-xs text-slate-500">Approve UPI &amp; Bank payout requests</p>
            </Link>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-civic-blue" />
                <h2 className="text-base font-semibold text-slate-900">
                  Municipal Authority Performance
                </h2>
              </div>
              {summary.disputed_complaints > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {summary.disputed_complaints} disputed resolution(s)
                </span>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Officer</th>
                    <th className="px-5 py-3">Department</th>
                    <th className="px-5 py-3">Assigned</th>
                    <th className="px-5 py-3">Resolved</th>
                    <th className="px-5 py-3">Overdue</th>
                    <th className="px-5 py-3">Avg Resolution Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.authority_performance || []).map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-medium text-slate-900">{a.name}</td>
                      <td className="px-5 py-3 text-xs text-slate-600">{a.department}</td>
                      <td className="px-5 py-3 font-mono text-xs">{a.assigned_count}</td>
                      <td className="px-5 py-3 font-mono text-xs text-emerald-700">
                        {a.resolved_count}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-red-700">
                        {a.overdue_count}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600">
                        {a.avg_resolution_hours} hrs
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Distribute Funds Confirmation Modal */}
      <Modal
        open={Boolean(distConfirmDept)}
        title={`Confirm Fund Distribution — ${distConfirmDept?.department_name || ""}`}
        onClose={() => setDistConfirmDept(null)}
      >
        {distConfirmDept && (
          <div className="space-y-4 text-sm">
            <p className="text-xs text-slate-600">
              Confirm equal distribution of <strong>{distConfirmDept.department_name}</strong> funds to all eligible active workers in this department.
            </p>
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Available Department Fund</span>
                <span className="font-mono font-semibold">{formatINR(distConfirmDept.available_balance)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Configured Threshold Pool</span>
                <span className="font-mono font-semibold">{formatINR(distConfirmDept.distribution_pool)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Eligible Active Workers</span>
                <span className="font-mono font-semibold">{distConfirmDept.eligible_workers_count}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount Per Worker</span>
                <span className="font-mono font-bold text-emerald-700">{formatINR(distConfirmDept.per_worker_amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Debited</span>
                <span className="font-mono font-bold">{formatINR(distConfirmDept.total_allocated_amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Retained Excess / Remainder</span>
                <span className="font-mono">{formatINR(distConfirmDept.remaining_after_distribution)}</span>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDistConfirmDept(null)}
                className="flex-1 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={distBusy}
                onClick={handleConfirmDistribute}
                className="flex-1 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                {distBusy ? "Distributing..." : "Confirm & Credit Wallets"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Distribution Success Report Modal */}
      <Modal
        open={Boolean(distReport)}
        title="Distribution Batch Completed"
        onClose={() => setDistReport(null)}
      >
        {distReport && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="font-bold">Batch {distReport.batch_code} Executed</p>
                <p>{distReport.department_name} worker wallets have been credited.</p>
              </div>
            </div>
            <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="flex justify-between">
                <span className="text-slate-500">Workers Credited</span>
                <span className="font-mono font-semibold">{distReport.eligible_workers_count}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Per Worker Credit</span>
                <span className="font-mono font-bold text-emerald-700">{formatINR(distReport.per_worker_amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Distributed</span>
                <span className="font-mono font-bold">{formatINR(distReport.total_allocated_amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Remainder Retained</span>
                <span className="font-mono">{formatINR(distReport.remainder_retained)}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </AppLayout>
  );
}
