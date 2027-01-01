import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Buildings,
  ChartBar,
  CheckCircle,
  ClipboardText,
  Clock,
  Folders,
  ListBullets,
  ShieldWarning,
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
import { EmptyState, ErrorBanner } from "../components/LoadingState";
import {
  Button,
  Card,
  CardHeader,
  StatCardSkeleton,
  TableSkeleton,
} from "../components/ui";
import { getApiErrorMessage } from "../services/api";
import {
  adminUsersApi,
  analyticsApi,
  complaintsApi,
} from "../services/civicService";
import { formatDateTime, STATUS_META } from "../utils/formatters";
import { CIVIC_EASE } from "../utils/motion";

const PRIORITY_COLORS = {
  CRITICAL: "#DC2626",
  HIGH: "#EA580C",
  MEDIUM: "#D97706",
  LOW: "#64748B",
};

const STATUS_COLORS = {
  REPORTED: "#64748B",
  UNDER_REVIEW: "#1D4ED8",
  ASSIGNED: "#4F46E5",
  IN_PROGRESS: "#D97706",
  RESOLVED_PENDING_CONFIRMATION: "#0D9488",
  REOPENED: "#E11D48",
  CLOSED: "#16A34A",
};

function AdminStatTile({ title, value, subtitle, icon: Icon, tone, delay = 0 }) {
  const toneClasses = {
    navy: "bg-slate-100 text-civic-navy border-slate-200",
    blue: "bg-blue-50 text-civic-blue border-blue-200",
    red: "bg-red-50 text-red-700 border-red-200",
    green: "bg-emerald-50 text-emerald-700 border-emerald-200",
    orange: "bg-orange-50 text-orange-700 border-orange-200",
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: CIVIC_EASE }}
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card transition duration-hover ease-civic hover:shadow-elevated"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="caption-3 uppercase tracking-wider text-slate-500">{title}</p>
          <p className="heading-5 mt-2 font-mono tabular-nums text-slate-900">
            {value}
          </p>
          {subtitle && (
            <p className="caption-5 mt-1 text-slate-500">{subtitle}</p>
          )}
        </div>
        {Icon && (
          <div
            className={`rounded-lg border p-2 shrink-0 ${
              toneClasses[tone] || toneClasses.blue
            }`}
          >
            <Icon className="h-5 w-5" weight="duotone" />
          </div>
        )}
      </div>
    </motion.div>
  );
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-floating">
      <p className="caption-3 text-slate-900">{label}</p>
      <div className="mt-1 space-y-0.5">
        {payload.map((entry) => (
          <p key={entry.name} className="caption-4 font-mono text-slate-700">
            {entry.name}: {entry.value}
          </p>
        ))}
      </div>
    </div>
  );
}

export function AdminDashboardPage() {
  const [data, setData] = useState(null);
  const [trends, setTrends] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [complaintsSample, setComplaintsSample] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [dashRes, trendsRes, deptRes, compRes, logsRes] = await Promise.all([
        analyticsApi.adminDashboard(),
        analyticsApi.trends().catch(() => ({ results: [] })),
        analyticsApi.departments().catch(() => ({ results: [] })),
        complaintsApi.list({ page_size: 100 }).catch(() => ({ results: [] })),
        adminUsersApi.auditLogs({ page_size: 8 }).catch(() => ({ results: [] })),
      ]);
      setData(dashRes);
      setTrends(trendsRes?.results || []);
      setDepartments(deptRes?.results || []);
      setComplaintsSample(compRes?.results || []);
      setAuditLogs(logsRes?.results || []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load admin dashboard."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const summary = data?.summary || {};
  const users = data?.users_summary || {};

  const statusDistribution = useMemo(() => {
    const counts = {};
    Object.keys(STATUS_META).forEach((k) => {
      counts[k] = 0;
    });
    complaintsSample.forEach((c) => {
      counts[c.status] = (counts[c.status] || 0) + 1;
    });
    return Object.keys(STATUS_META).map((k) => ({
      status: k,
      name:
        k === "RESOLVED_PENDING_CONFIRMATION"
          ? "Pending confirm"
          : (STATUS_META[k]?.label || k),
      count: counts[k] || 0,
      color: STATUS_COLORS[k] || "#64748B",
    }));
  }, [complaintsSample]);

  const quickActions = [
    {
      to: "/admin/analytics",
      title: "City analytics",
      desc: "Trends, wards, and performance charts",
      icon: ChartBar,
    },
    {
      to: "/admin/complaints",
      title: "Manage complaints",
      desc: "Overrides, assignments, and disputes",
      icon: ClipboardText,
    },
    {
      to: "/admin/users",
      title: "Users and officers",
      desc: "Create authorities and assign roles",
      icon: Users,
    },
    {
      to: "/admin/departments",
      title: "Departments",
      desc: "Manage operational civic units",
      icon: Buildings,
    },
    {
      to: "/admin/categories",
      title: "Issue categories",
      desc: "Routing rules and baseline weights",
      icon: Folders,
    },
    {
      to: "/admin/sla",
      title: "SLA policies",
      desc: "Resolution windows and duplicate radius",
      icon: Clock,
    },
  ];

  return (
    <AppLayout
      title="City Super Administrator Dashboard"
      subtitle="City wide civic governance, authority accountability, and SLA performance"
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
          {/* KPI Summary Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <AdminStatTile
              title="Total complaints"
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

          {/* Quick Administrative Actions */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {quickActions.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card transition duration-hover ease-civic hover:border-civic-blue hover:shadow-elevated civic-focus"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="rounded-lg border border-blue-200 bg-civic-sky p-2 text-civic-blue">
                      <Icon className="h-4 w-4" weight="duotone" />
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-400" weight="bold" />
                  </div>
                  <p className="title-4 mt-3 text-slate-900">{item.title}</p>
                  <p className="caption-5 mt-1 text-slate-500">{item.desc}</p>
                </Link>
              );
            })}
          </div>

          {/* Trends, Status & Priority Charts */}
          <div className="grid gap-6 lg:grid-cols-3">
            <Card padding="lg" className="lg:col-span-2">
              <CardHeader
                title="Complaint trends"
                subtitle="Monthly reported, resolved, and critical volume"
                action={
                  <Link
                    to="/admin/analytics"
                    className="inline-flex items-center gap-1 button-sm text-civic-blue hover:underline civic-focus rounded"
                  >
                    <span>Full analytics</span>
                    <ArrowRight className="h-4 w-4" weight="bold" />
                  </Link>
                }
              />
              {trends.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    title="No trend data yet"
                    description="Monthly trends populate as complaints are submitted."
                  />
                </div>
              ) : (
                <div className="mt-4 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trends}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip content={<ChartTooltip />} />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="reported"
                        name="Reported"
                        stroke="#1D4ED8"
                        strokeWidth={2}
                      />
                      <Line
                        type="monotone"
                        dataKey="resolved"
                        name="Resolved"
                        stroke="#16A34A"
                        strokeWidth={2}
                      />
                      <Line
                        type="monotone"
                        dataKey="critical"
                        name="Critical"
                        stroke="#DC2626"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card padding="lg">
              <CardHeader
                title="Priority distribution"
                subtitle="Effective city wide severity tiers"
              />
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.priority_distribution || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="priority" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar dataKey="count" name="Complaints" radius={[6, 6, 0, 0]}>
                      {(data?.priority_distribution || []).map((entry) => (
                        <Cell
                          key={entry.priority}
                          fill={PRIORITY_COLORS[entry.priority] || "#64748B"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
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
    </AppLayout>
  );
}
