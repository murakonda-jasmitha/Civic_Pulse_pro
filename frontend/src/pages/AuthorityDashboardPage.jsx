import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowsClockwise,
  Buildings,
  CheckCircle,
  ClipboardText,
  Clock,
  MapPin,
  ShieldWarning,
  UserCheck,
  Warning,
} from "@phosphor-icons/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner } from "../components/LoadingState";
import { OverdueBadge, PriorityBadge, StatusBadge } from "../components/StatusBadge";
import {
  Button,
  Card,
  CardHeader,
  StatCardSkeleton,
  TableSkeleton,
} from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getApiErrorMessage } from "../services/api";
import { analyticsApi, complaintsApi } from "../services/civicService";
import { formatRelativeDeadline, STATUS_META } from "../utils/formatters";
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

function AuthorityStatTile({ title, value, subtitle, icon: Icon, tone, delay = 0 }) {
  const toneClasses = {
    navy: "bg-slate-100 text-civic-navy border-slate-200",
    blue: "bg-blue-50 text-civic-blue border-blue-200",
    orange: "bg-orange-50 text-orange-700 border-orange-200",
    red: "bg-red-50 text-red-700 border-red-200",
    green: "bg-emerald-50 text-emerald-700 border-emerald-200",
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
      <p className="caption-4 mt-0.5 font-mono text-civic-blue">
        {payload[0].value} complaint(s)
      </p>
    </div>
  );
}

export function AuthorityDashboardPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [dash, setDash] = useState(null);
  const [overdueList, setOverdueList] = useState([]);
  const [assignedList, setAssignedList] = useState([]);
  const [deptInsights, setDeptInsights] = useState([]);
  const [loading, setLoading] = useState(true);
  const [runningSla, setRunningSla] = useState(false);
  const [error, setError] = useState("");
  const [slaMsg, setSlaMsg] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [d, o, assigned, depts] = await Promise.all([
        analyticsApi.authorityDashboard(),
        complaintsApi.overdue(),
        complaintsApi
          .list({
            assigned_to_me: "true",
            page_size: 5,
            ordering: "-priority_score,-created_at",
          })
          .catch(() => ({ results: [] })),
        analyticsApi.departments().catch(() => ({ results: [] })),
      ]);
      setDash(d);
      setOverdueList(o?.results || []);
      setAssignedList(assigned?.results || []);
      setDeptInsights(depts?.results || []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load authority dashboard."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRunSlaCheck = async () => {
    setSlaMsg("");
    setRunningSla(true);
    try {
      const res = await complaintsApi.runSlaCheck();
      const summaryText = `SLA check complete: ${res.overdue_count} overdue, ${res.escalations_created} new escalation(s), ${res.notifications_sent} alert(s) sent.`;
      setSlaMsg(summaryText);
      toast.info(summaryText, "SLA scan finished");
      load();
    } catch (err) {
      const msg = getApiErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setRunningSla(false);
    }
  };

  const summary = dash?.summary || {};

  const derived = useMemo(() => {
    const statusMap = {};
    (dash?.status_breakdown || []).forEach((item) => {
      statusMap[item.status] = item.count;
    });

    const pendingCount = (statusMap.REPORTED || 0) + (statusMap.UNDER_REVIEW || 0);
    const inProgressCount =
      (statusMap.ASSIGNED || 0) +
      (statusMap.IN_PROGRESS || 0) +
      (statusMap.REOPENED || 0);

    const priorityMap = {};
    (dash?.priority_distribution || []).forEach((item) => {
      priorityMap[item.priority] = item.count;
    });
    const highCount = priorityMap.HIGH || 0;
    const criticalCount = summary.critical_complaints ?? priorityMap.CRITICAL ?? 0;

    const statusChartData = Object.keys(STATUS_META).map((key) => ({
      status: key,
      name:
        key === "RESOLVED_PENDING_CONFIRMATION"
          ? "Pending confirm"
          : (STATUS_META[key]?.label || key),
      count: statusMap[key] || 0,
      color: STATUS_COLORS[key] || "#64748B",
    }));

    const userDeptStats = user?.department
      ? deptInsights.find((d) => d.department_id === user.department)
      : null;

    return {
      pendingCount,
      inProgressCount,
      highCount,
      criticalCount,
      statusChartData,
      userDeptStats,
    };
  }, [dash, summary.critical_complaints, deptInsights, user?.department]);

  return (
    <AppLayout
      title="Municipal Authority Dashboard"
      subtitle="Department triage queue, SLA compliance monitor, and priority distribution"
    >
      {/* Welcome & Department Identity Card */}
      <Card padding="lg" className="mb-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-civic-sky px-3 py-1 caption-3 text-civic-blue">
              <Buildings className="h-4 w-4" weight="fill" />
              <span>
                {user?.department_name || "City wide authority access"}
                {user?.designation ? ` | ${user.designation}` : ""}
              </span>
            </div>
            <h2 className="heading-5 mt-3 text-slate-900">
              Welcome, {user?.full_name || user?.username}
            </h2>
            <p className="body-6 mt-1 text-slate-600">
              Review priority sorted complaints, assign field officers, and monitor
              active SLA deadlines across your department.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link to="/authority/complaints">
              <Button variant="primary" size="md" iconRight={ArrowRight}>
                Open department queue
              </Button>
            </Link>
            <Link to="/authority/complaints?assigned_to_me=true">
              <Button variant="secondary" size="md" icon={UserCheck}>
                Assigned to me
              </Button>
            </Link>
            <Link to="/map">
              <Button variant="secondary" size="md" icon={MapPin}>
                Hotspot map
              </Button>
            </Link>
            <Button
              type="button"
              variant="secondary"
              size="md"
              icon={ArrowsClockwise}
              loading={runningSla}
              onClick={handleRunSlaCheck}
            >
              {runningSla ? "Scanning SLA" : "Run SLA check"}
            </Button>
          </div>
        </div>
      </Card>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      {slaMsg && (
        <div className="mb-6 rounded-2xl border border-blue-200 bg-civic-sky px-4 py-3 caption-1 text-civic-navy">
          {slaMsg}
        </div>
      )}

      {loading ? (
        <div className="space-y-6">
          <StatCardSkeleton count={6} />
          <TableSkeleton rows={4} columns={5} />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Animated KPI Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <AuthorityStatTile
              title="Total assigned to you"
              value={dash?.assigned_to_me ?? 0}
              subtitle={`${summary.open_complaints ?? 0} open in queue (${summary.total_complaints ?? 0} total)`}
              icon={UserCheck}
              tone="navy"
              delay={0}
            />
            <AuthorityStatTile
              title="Pending triage"
              value={derived.pendingCount}
              subtitle="Reported or under review"
              icon={ClipboardText}
              tone="blue"
              delay={0.05}
            />
            <AuthorityStatTile
              title="In progress"
              value={derived.inProgressCount}
              subtitle={`${summary.pending_confirmation ?? 0} awaiting citizen confirmation`}
              icon={Clock}
              tone="orange"
              delay={0.1}
            />
            <AuthorityStatTile
              title="Resolved"
              value={summary.resolved_complaints ?? 0}
              subtitle={`${summary.closed_complaints ?? 0} citizen confirmed (${summary.resolution_rate_percent ?? 0}% rate)`}
              icon={CheckCircle}
              tone="green"
              delay={0.15}
            />
            <AuthorityStatTile
              title="Critical and high priority"
              value={`${derived.criticalCount} / ${derived.highCount}`}
              subtitle="24h Critical and 48h High SLA targets"
              icon={ShieldWarning}
              tone="red"
              delay={0.2}
            />
            <AuthorityStatTile
              title="SLA overdue indicators"
              value={summary.overdue_complaints ?? 0}
              subtitle={`${dash?.active_escalations ?? 0} active escalation(s) | Avg ${summary.average_resolution_hours ?? 0}h`}
              icon={Warning}
              tone="red"
              delay={0.25}
            />
          </div>

          {/* Workflow Pipeline Indicator */}
          <Card padding="lg">
            <CardHeader
              title="Complaint resolution workflow"
              subtitle="Authorities advance active issues through triage and repair; only the reporting citizen can confirm final closure"
            />
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
              {derived.statusChartData
                .filter((s) => s.status !== "REOPENED")
                .map((stage, idx) => (
                  <div
                    key={stage.status}
                    className="rounded-xl border border-slate-200 bg-civic-subtle p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono caption-4 text-slate-500">
                        0{idx + 1}
                      </span>
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: stage.color }}
                      />
                    </div>
                    <p className="title-4 mt-1 text-slate-900">{stage.name}</p>
                    <p className="heading-6 mt-1 font-mono text-civic-navy">
                      {stage.count}
                    </p>
                  </div>
                ))}
            </div>
          </Card>

          {/* Analytics Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card padding="lg">
              <CardHeader
                title="Complaint status analytics"
                subtitle="Active workflow stage distribution"
              />
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={derived.statusChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {derived.statusChartData.map((entry) => (
                        <Cell key={entry.status} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card padding="lg">
              <CardHeader
                title="Priority distribution"
                subtitle="Queue breakdown by effective priority tier"
              />
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dash?.priority_distribution || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="priority" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {(dash?.priority_distribution || []).map((entry) => (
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

          {/* Overdue SLA Alerts & Recent Assigned Complaints */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card padding="lg">
              <CardHeader
                title={`Overdue SLA alerts (${overdueList.length})`}
                subtitle="Active issues past resolution deadline"
                action={
                  <Link
                    to="/authority/complaints?is_overdue=true"
                    className="inline-flex items-center gap-1 button-sm text-civic-blue hover:underline civic-focus rounded"
                  >
                    <span>Manage all</span>
                    <ArrowRight className="h-4 w-4" weight="bold" />
                  </Link>
                }
              />

              {overdueList.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    title="No active overdue complaints"
                    description="All open tickets in your department are currently within SLA windows."
                  />
                </div>
              ) : (
                <div className="mt-4 max-h-80 space-y-3 overflow-y-auto pr-1">
                  {overdueList.map((c) => (
                    <Link
                      key={c.id}
                      to={`/complaints/${c.id}`}
                      className="block rounded-xl border border-red-200 bg-red-50/50 p-3 transition duration-hover ease-civic hover:border-red-400 hover:bg-red-50 civic-focus"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono caption-3 text-civic-navy">
                          {c.reference_id}
                        </span>
                        <OverdueBadge isOverdue />
                      </div>
                      <p className="title-4 mt-2 text-slate-900">{c.title}</p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 caption-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <PriorityBadge
                            level={c.effective_priority_level}
                            score={c.priority_score}
                          />
                          <StatusBadge status={c.status} />
                        </div>
                        <span className="font-mono text-red-700">
                          {formatRelativeDeadline(c.sla_deadline, c.status)}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            <Card padding="lg">
              <CardHeader
                title={`Recent assigned complaints (${assignedList.length})`}
                subtitle="Highest priority issues assigned directly to your account"
                action={
                  <Link
                    to="/authority/complaints?assigned_to_me=true"
                    className="inline-flex items-center gap-1 button-sm text-civic-blue hover:underline civic-focus rounded"
                  >
                    <span>View mine</span>
                    <ArrowRight className="h-4 w-4" weight="bold" />
                  </Link>
                }
              />

              {assignedList.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    title="No complaints assigned directly to you"
                    description="Open the department queue to claim or assign incoming issues."
                    action={
                      <Link to="/authority/complaints">
                        <Button variant="secondary" size="sm">
                          Browse department queue
                        </Button>
                      </Link>
                    }
                  />
                </div>
              ) : (
                <div className="mt-4 max-h-80 space-y-3 overflow-y-auto pr-1">
                  {assignedList.map((c) => (
                    <Link
                      key={c.id}
                      to={`/complaints/${c.id}`}
                      className="block rounded-xl border border-slate-200 bg-white p-3 transition duration-hover ease-civic hover:border-civic-blue hover:bg-slate-50 civic-focus"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono caption-3 text-civic-navy">
                          {c.reference_id}
                        </span>
                        <PriorityBadge
                          level={c.effective_priority_level}
                          score={c.priority_score}
                        />
                      </div>
                      <p className="title-4 mt-2 text-slate-900">{c.title}</p>
                      <p className="caption-5 mt-1 text-slate-500">
                        {c.category_name} | {c.address}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <StatusBadge status={c.status} />
                        <span className="caption-5 font-mono text-slate-600">
                          {formatRelativeDeadline(c.sla_deadline, c.status)}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Department Performance Insights */}
          <Card padding="lg">
            <CardHeader
              title="Department performance insights"
              subtitle={
                derived.userDeptStats
                  ? `${derived.userDeptStats.department}: ${derived.userDeptStats.resolved} resolved, ${derived.userDeptStats.avg_resolution_hours}h average turnaround`
                  : "Live resolution throughput and SLA compliance across municipal departments"
              }
            />

            {deptInsights.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="No department analytics available"
                  description="Department throughput metrics appear here once departments are active."
                />
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {deptInsights.map((dept) => {
                  const isMyDept = user?.department === dept.department_id;
                  const resolutionPct =
                    dept.total > 0
                      ? Math.round((dept.resolved / dept.total) * 100)
                      : 0;
                  return (
                    <div
                      key={dept.department_id}
                      className={`rounded-xl border p-4 ${
                        isMyDept
                          ? "border-civic-blue bg-civic-sky"
                          : "border-slate-200 bg-civic-subtle"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono caption-3 text-civic-navy">
                          {dept.code}
                        </span>
                        {isMyDept && (
                          <span className="rounded-full border border-blue-200 bg-white px-2 py-0.5 caption-4 text-civic-blue">
                            Your department
                          </span>
                        )}
                      </div>
                      <p className="title-4 mt-2 text-slate-900">{dept.department}</p>

                      <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-white p-2 text-center">
                        <div>
                          <p className="caption-5 text-slate-500">Open</p>
                          <p className="body-4 font-mono text-slate-900">{dept.open}</p>
                        </div>
                        <div>
                          <p className="caption-5 text-slate-500">Resolved</p>
                          <p className="body-4 font-mono text-emerald-700">
                            {dept.resolved}
                          </p>
                        </div>
                        <div>
                          <p className="caption-5 text-slate-500">Overdue</p>
                          <p className="body-4 font-mono text-red-700">{dept.overdue}</p>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between caption-5 text-slate-600">
                        <span>Resolution rate: {resolutionPct}%</span>
                        <span className="font-mono">
                          Avg {dept.avg_resolution_hours}h
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}
    </AppLayout>
  );
}
