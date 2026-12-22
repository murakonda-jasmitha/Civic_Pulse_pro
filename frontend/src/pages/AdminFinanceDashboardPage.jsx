import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowDownToLine,
  Building2,
  CheckCircle2,
  Clock,
  HandCoins,
  HardHat,
  Landmark,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppLayout } from "../components/AppLayout";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { StatCard } from "../components/StatCard";
import { getApiErrorMessage } from "../services/api";
import { financeApi, metaApi } from "../services/civicService";
import { FINANCE_STATUS_META, formatDateTime, formatINR } from "../utils/formatters";

export function AdminFinanceDashboardPage() {
  const [departments, setDepartments] = useState([]);
  const [deptFilter, setDeptFilter] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ledgerModal, setLedgerModal] = useState(null);

  useEffect(() => {
    metaApi.getDepartments().then(setDepartments).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = deptFilter ? { department: deptFilter } : {};
      const res = await financeApi.adminDashboard(params);
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load financial dashboard."));
    } finally {
      setLoading(false);
    }
  }, [deptFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const openDepartmentLedger = async (dept) => {
    try {
      const res = await financeApi.getDepartmentTransactions(dept.id, { page_size: 25 });
      setLedgerModal({ dept, transactions: res.results || res || [] });
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const s = data?.summary || {};

  return (
    <AppLayout
      title="Department Finance & Distribution Overview"
      subtitle="Real-time department donation pools, worker wallet balances, and payout analytics"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Total Donations Collected"
              value={formatINR(s.total_donations_collected)}
              subtitle={`${s.total_departments ?? 0} active departments`}
              icon={Landmark}
              tone="navy"
            />
            <StatCard
              title="Available Dept Funds"
              value={formatINR(s.total_available_department_funds)}
              subtitle="Undistributed isolated pools"
              icon={Building2}
              tone="blue"
            />
            <StatCard
              title="Total Distributed"
              value={formatINR(s.total_amount_distributed)}
              subtitle={`${s.active_workers ?? 0}/${s.total_workers ?? 0} active workers`}
              icon={HandCoins}
              tone="green"
            />
            <StatCard
              title="Worker Wallet Balances"
              value={formatINR(s.total_worker_wallet_balances)}
              subtitle="Aggregate available worker funds"
              icon={Wallet}
              tone="blue"
            />
            <StatCard
              title="Registered Workers"
              value={s.total_workers ?? 0}
              subtitle={`${s.active_workers ?? 0} eligible for distribution`}
              icon={HardHat}
              tone="navy"
            />
            <StatCard
              title="Pending Withdrawals"
              value={`${s.pending_withdrawals_count ?? 0}`}
              subtitle={formatINR(s.pending_withdrawals_amount)}
              icon={Clock}
              tone="orange"
            />
            <StatCard
              title="Successful Withdrawals"
              value={`${s.successful_withdrawals_count ?? 0}`}
              subtitle={formatINR(s.successful_withdrawals_amount)}
              icon={CheckCircle2}
              tone="green"
            />
            <StatCard
              title="Distribution Batches"
              value={(data?.recent_distributions || []).length}
              subtitle="Recent department payouts"
              icon={ArrowDownToLine}
              tone="blue"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">
              Department-Wise Donation &amp; Distribution Analytics (INR)
            </h2>
            <div className="mt-4 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.department_analytics || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="code" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(val) => formatINR(val)} />
                  <Legend />
                  <Bar dataKey="collected" name="Collected" fill="#0F2544" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="available" name="Available" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="distributed" name="Distributed" fill="#16A34A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Department Ledger Summary */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Department Account Balances &amp; Ledgers
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Active Workers</th>
                    <th className="px-4 py-3">Collected</th>
                    <th className="px-4 py-3">Available</th>
                    <th className="px-4 py-3">Distributed</th>
                    <th className="px-4 py-3">Threshold</th>
                    <th className="px-4 py-3 text-right">Ledger</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.department_analytics || []).map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {d.name} ({d.code})
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{d.workers_count}</td>
                      <td className="px-4 py-3 font-mono text-xs">{formatINR(d.collected)}</td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-civic-blue">
                        {formatINR(d.available)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-emerald-700">
                        {formatINR(d.distributed)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{formatINR(d.threshold)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openDepartmentLedger(d)}
                          className="rounded border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          View Ledger
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Distribution History */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Recent Distribution History
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Batch ID</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Workers</th>
                    <th className="px-4 py-3">Per Worker</th>
                    <th className="px-4 py-3">Total Allocated</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.recent_distributions || []).map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-civic-navy">
                        {b.batch_code}
                      </td>
                      <td className="px-4 py-3 text-xs">{b.department_name}</td>
                      <td className="px-4 py-3 font-mono text-xs">{b.eligible_workers_count}</td>
                      <td className="px-4 py-3 font-mono text-xs">{formatINR(b.per_worker_amount)}</td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold">
                        {formatINR(b.total_allocated_amount)}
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(ledgerModal)}
        title={ledgerModal ? `${ledgerModal.dept.name} Account Ledger` : ""}
        onClose={() => setLedgerModal(null)}
        maxWidth="max-w-2xl"
      >
        {ledgerModal && (
          <div className="space-y-3">
            {ledgerModal.transactions.length === 0 ? (
              <p className="text-sm text-slate-500">No ledger transactions yet.</p>
            ) : (
              <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 text-xs">
                {ledgerModal.transactions.map((t) => (
                  <div key={t.id} className="py-2.5 flex items-start justify-between gap-4">
                    <div>
                      <p className="font-mono font-semibold text-civic-navy">{t.reference_id}</p>
                      <p className="text-slate-600">{t.description}</p>
                      <p className="text-[11px] text-slate-400">{formatDateTime(t.created_at)}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono font-semibold ${
                          t.transaction_type === "DONATION_CREDIT"
                            ? "text-emerald-700"
                            : "text-orange-700"
                        }`}
                      >
                        {t.transaction_type === "DONATION_CREDIT" ? "+" : "-"}
                        {formatINR(t.amount)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Bal: {formatINR(t.balance_after)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </AppLayout>
  );
}
