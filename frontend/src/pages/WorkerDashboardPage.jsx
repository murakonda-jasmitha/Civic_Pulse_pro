import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDownToLine,
  Bell,
  Building2,
  CheckCircle2,
  Clock,
  Wallet,
} from "lucide-react";
import { WorkerLayout } from "../components/WorkerLayout";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { StatCard } from "../components/StatCard";
import { getApiErrorMessage } from "../services/api";
import { financeApi } from "../services/civicService";
import { FINANCE_STATUS_META, formatDateTime, formatINR } from "../utils/formatters";

export function WorkerDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await financeApi.workerDashboard();
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load worker dashboard."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const worker = data?.worker || {};
  const wallet = data?.wallet || {};

  return (
    <WorkerLayout
      title="Worker Wallet & Accountability Dashboard"
      subtitle="Personal profile, department assignment, digital wallet balance, and withdrawal tracking"
    >
      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="space-y-6">
          {/* Profile & Department Banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-civic-navy">
                  {worker.worker_code}
                </span>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  {worker.employment_status}
                </span>
              </div>
              <h2 className="text-lg font-bold text-slate-900">{worker.full_name}</h2>
              <p className="flex items-center gap-1.5 text-xs text-slate-600">
                <Building2 className="h-3.5 w-3.5 text-civic-blue" />
                {worker.department_name} · {worker.designation} · Joined {worker.joining_date}
              </p>
            </div>
            <div className="flex gap-2">
              <Link
                to="/worker/wallet"
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Full Ledger
              </Link>
              <Link
                to="/worker/withdraw"
                className="inline-flex items-center gap-1.5 rounded-lg bg-civic-navy px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <ArrowDownToLine className="h-4 w-4" />
                Withdraw Funds
              </Link>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Available Wallet Balance"
              value={formatINR(wallet.available_balance)}
              subtitle="Ready for UPI / Bank withdrawal"
              icon={Wallet}
              tone="green"
            />
            <StatCard
              title="Total Credits Received"
              value={formatINR(wallet.total_received)}
              subtitle="From department distributions"
              icon={CheckCircle2}
              tone="blue"
            />
            <StatCard
              title="Total Withdrawn"
              value={formatINR(wallet.total_withdrawn)}
              subtitle="Verified completed payouts"
              icon={ArrowDownToLine}
              tone="navy"
            />
            <StatCard
              title="Pending Withdrawal"
              value={formatINR(wallet.pending_withdrawal_balance)}
              subtitle="Reserved during payout processing"
              icon={Clock}
              tone="orange"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Recent Transactions */}
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  Recent Wallet Transactions
                </h3>
                <Link to="/worker/wallet" className="text-xs font-semibold text-civic-blue hover:underline">
                  View All →
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {(data?.transactions || []).length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No wallet credits or withdrawals yet.
                  </p>
                ) : (
                  data.transactions.slice(0, 6).map((t) => (
                    <div key={t.id} className="flex items-center justify-between px-5 py-3 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">{t.transaction_type}</p>
                        <p className="text-slate-500">{t.description}</p>
                        <p className="text-[11px] text-slate-400">{formatDateTime(t.created_at)}</p>
                      </div>
                      <div className="text-right">
                        <p
                          className={`font-mono font-bold ${
                            t.transaction_type.includes("CREDIT") || t.transaction_type.includes("REFUND")
                              ? "text-emerald-700"
                              : "text-orange-700"
                          }`}
                        >
                          {t.transaction_type.includes("CREDIT") || t.transaction_type.includes("REFUND")
                            ? "+"
                            : "-"}
                          {formatINR(t.amount)}
                        </p>
                        <p className="text-[11px] text-slate-400">Bal: {formatINR(t.balance_after)}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Withdrawals & Notifications */}
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Recent Withdrawal Requests
                  </h3>
                  <Link to="/worker/withdraw" className="text-xs font-semibold text-civic-blue hover:underline">
                    New Request →
                  </Link>
                </div>
                <div className="divide-y divide-slate-100">
                  {(data?.withdrawals || []).length === 0 ? (
                    <p className="p-6 text-center text-xs text-slate-500">
                      No withdrawal requests submitted yet.
                    </p>
                  ) : (
                    data.withdrawals.slice(0, 5).map((w) => (
                      <div key={w.id} className="flex items-center justify-between px-5 py-3 text-xs">
                        <div>
                          <p className="font-mono font-semibold text-civic-navy">{w.request_code}</p>
                          <p className="text-slate-500">
                            {w.method} · {formatDateTime(w.created_at)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono font-semibold text-slate-900">{formatINR(w.amount)}</p>
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[10px] font-semibold ${
                              FINANCE_STATUS_META[w.status] || ""
                            }`}
                          >
                            {w.status}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Bell className="h-4 w-4 text-civic-blue" />
                  Notifications ({data?.notifications_count ?? 0} unread)
                </h3>
                <div className="mt-3 space-y-2">
                  {(data?.recent_notifications || []).slice(0, 4).map((n) => (
                    <div key={n.id} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                      <p className="font-semibold text-slate-900">{n.title}</p>
                      <p className="text-slate-600">{n.message}</p>
                    </div>
                  ))}
                  {!(data?.recent_notifications || []).length && (
                    <p className="text-xs text-slate-500">No notifications yet.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </WorkerLayout>
  );
}
