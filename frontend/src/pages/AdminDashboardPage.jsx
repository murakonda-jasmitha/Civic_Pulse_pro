import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardList,
  ShieldAlert,
  Users,
  Warning,
} from "@phosphor-icons/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppLayout } from "../components/AppLayout";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { StatCard } from "../components/StatCard";
import { getApiErrorMessage } from "../services/api";
import { analyticsApi } from "../services/civicService";

export function AdminDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [distConfirmDept, setDistConfirmDept] = useState(null);
  const [distReport, setDistReport] = useState(null);
  const [distBusy, setDistBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await analyticsApi.adminDashboard();
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load admin dashboard."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, []);

  const summary = data?.summary || {};
  const users = data?.users_summary || {};

  return (
    <AppLayout
      title="City Super Administrator Dashboard"
      subtitle="City-wide civic governance, authority performance, and SLA accountability"
    >
      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      {loading ? (
        <div className="space-y-6">
          <StatCardSkeleton count={6} />
          <TableSkeleton rows={5} columns={5} />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Total City Complaints"
              value={summary.total_complaints ?? 0}
              subtitle={`${summary.open_complaints ?? 0} open | ${summary.closed_complaints ?? 0} closed`}
              icon={ClipboardText}
              tone="navy"
              delay={0}
            />
            <AdminStatTile
              title="Citizens and authorities"
              value={`${users.citizens ?? 0} / ${users.authorities ?? 0}`}
              subtitle={`${users.total_users ?? 0} total accounts | ${users.departments ?? 0} departments`}
              icon={Users}
              tone="blue"
              delay={0.05}
            />
            <AdminStatTile
              title="Open vs resolved"
              value={`${summary.open_complaints ?? 0} / ${summary.resolved_complaints ?? 0}`}
              subtitle={`${summary.resolution_rate_percent ?? 0}% rate | Avg ${summary.average_resolution_hours ?? 0}h`}
              icon={CheckCircle}
              tone="green"
              delay={0.1}
            />
            <AdminStatTile
              title="Critical complaints"
              value={summary.critical_complaints ?? 0}
              subtitle="Highest impact triage tier (24h SLA)"
              icon={ShieldWarning}
              tone="red"
              delay={0.15}
            />
            <AdminStatTile
              title="SLA violations"
              value={summary.overdue_complaints ?? 0}
              subtitle={`${summary.disputed_complaints ?? 0} disputed resolution(s)`}
              icon={Warning}
              tone="orange"
              delay={0.2}
            />
            <AdminStatTile
              title="Active categories"
              value={users.categories ?? 0}
              subtitle={`${summary.pending_confirmation ?? 0} awaiting citizen sign off`}
              icon={Folders}
              tone="blue"
              delay={0.25}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              to="/admin/analytics"
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-civic-blue"
            >
              <p className="text-sm font-semibold text-civic-navy">City Hotspot Analytics →</p>
              <p className="mt-1 text-xs text-slate-500">Charts by ward, category, department, and month</p>
            </Link>
            <Link
              to="/admin/users"
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-civic-blue"
            >
              <p className="text-sm font-semibold text-civic-navy">Manage Accounts →</p>
              <p className="mt-1 text-xs text-slate-500">Create authorities and assign departments</p>
            </Link>
            <Link
              to="/admin/sla"
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-civic-blue"
            >
              <p className="text-sm font-semibold text-civic-navy">SLA &amp; Duplicate Radius →</p>
              <p className="mt-1 text-xs text-slate-500">Configure escalation windows and 100m radius</p>
            </Link>
            <Link
              to="/admin/complaints"
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-civic-blue"
            >
              <p className="text-sm font-semibold text-civic-navy">Override &amp; Disputed Issues →</p>
              <p className="mt-1 text-xs text-slate-500">Review priority overrides and reopened disputes</p>
            </Link>
          </div>

          {/* Status Distribution & Department Performance */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card padding="lg">
              <CardHeader
                title="Status distribution"
                subtitle="Current lifecycle stage breakdown across recent city records"
              />
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar dataKey="count" name="Complaints" radius={[6, 6, 0, 0]}>
                      {statusDistribution.map((entry) => (
                        <Cell key={entry.status} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card padding="lg">
              <CardHeader
                title="Department performance"
                subtitle="Open, resolved, and overdue counts per municipal unit"
              />
              {departments.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    title="No departments configured"
                    description="Create departments to monitor unit performance."
                  />
                </div>
              ) : (
                <div className="mt-4 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={departments}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="code" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip content={<ChartTooltip />} />
                      <Legend />
                      <Bar dataKey="open" name="Open" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
                      <Bar
                        dataKey="resolved"
                        name="Resolved"
                        fill="#16A34A"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="overdue"
                        name="Overdue"
                        fill="#DC2626"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>

          {/* Authority Performance & Recent Admin Activity */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card padding="lg" className="lg:col-span-7">
              <CardHeader
                title="Municipal authority performance"
                subtitle="Officer workload, turnaround, and overdue count"
                action={
                  summary.disputed_complaints > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 caption-3 text-rose-700">
                      <ShieldWarning className="h-3.5 w-3.5" weight="fill" />
                      <span>{summary.disputed_complaints} disputed</span>
                    </span>
                  )
                }
              />

              {/* Desktop Table */}
              <div className="mt-4 hidden overflow-hidden rounded-xl border border-slate-200 md:block">
                <table className="w-full text-left">
                  <thead className="bg-civic-subtle caption-3 uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Officer</th>
                      <th className="px-4 py-3">Department</th>
                      <th className="px-4 py-3">Assigned</th>
                      <th className="px-4 py-3">Resolved</th>
                      <th className="px-4 py-3">Overdue</th>
                      <th className="px-4 py-3">Avg time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {(data?.authority_performance || []).map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 body-4 text-slate-900">{a.name}</td>
                        <td className="px-4 py-3 caption-4 text-slate-600">
                          {a.department}
                        </td>
                        <td className="px-4 py-3 font-mono caption-4">
                          {a.assigned_count}
                        </td>
                        <td className="px-4 py-3 font-mono caption-4 text-emerald-700">
                          {a.resolved_count}
                        </td>
                        <td className="px-4 py-3 font-mono caption-4 text-red-700">
                          {a.overdue_count}
                        </td>
                        <td className="px-4 py-3 font-mono caption-4 text-slate-600">
                          {a.avg_resolution_hours}h
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="mt-4 space-y-2 md:hidden">
                {(data?.authority_performance || []).map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-slate-200 bg-civic-subtle p-3"
                  >
                    <p className="title-4 text-slate-900">{a.name}</p>
                    <p className="caption-5 text-slate-500">{a.department}</p>
                    <div className="mt-2 grid grid-cols-4 gap-2 rounded-lg border border-slate-200 bg-white p-2 text-center caption-5">
                      <div>
                        <span className="block text-slate-500">Assigned</span>
                        <strong className="font-mono text-slate-900">
                          {a.assigned_count}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-slate-500">Resolved</span>
                        <strong className="font-mono text-emerald-700">
                          {a.resolved_count}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-slate-500">Overdue</span>
                        <strong className="font-mono text-red-700">
                          {a.overdue_count}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-slate-500">Avg</span>
                        <strong className="font-mono text-slate-700">
                          {a.avg_resolution_hours}h
                        </strong>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Recent Administrative Activity */}
            <Card padding="lg" className="lg:col-span-5">
              <CardHeader
                title="Recent governance activity"
                subtitle="Latest immutable entries from AdminAuditLog"
              />
              {auditLogs.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    title="No audit events logged yet"
                    description="User, department, category, SLA, and priority override actions appear here."
                  />
                </div>
              ) : (
                <div className="mt-4 max-h-96 space-y-2 overflow-y-auto pr-1">
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl border border-slate-200 bg-civic-subtle p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-mono caption-3 text-civic-navy">
                          <ListBullets className="h-3.5 w-3.5" weight="bold" />
                          <span>{log.action}</span>
                        </span>
                        <span className="caption-5 text-slate-500">
                          {formatDateTime(log.created_at)}
                        </span>
                      </div>
                      <p className="caption-4 mt-1 text-slate-700">
                        Target: {log.target_type} ({log.target_id})
                        {log.actor_username ? ` by ${log.actor_username}` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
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
