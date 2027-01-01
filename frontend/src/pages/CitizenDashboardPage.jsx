import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle,
  ClipboardText,
  Clock,
  FilePlus,
  ListChecks,
  MapPin,
  ShieldCheck,
  WarningOctagon,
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
import { CivicMap } from "../components/CivicMap";
import { EmptyState, ErrorBanner } from "../components/LoadingState";
import { PriorityBadge, StatusBadge } from "../components/StatusBadge";
import {
  Button,
  Card,
  CardHeader,
  StatCardSkeleton,
  TableSkeleton,
} from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../services/api";
import { analyticsApi, complaintsApi } from "../services/civicService";
import { formatDateTime } from "../utils/formatters";
import { CIVIC_EASE } from "../utils/motion";

const PRIORITY_COLORS = {
  CRITICAL: "#DC2626",
  HIGH: "#EA580C",
  MEDIUM: "#D97706",
  LOW: "#64748B",
};

const STATUS_CHART_ORDER = [
  { key: "REPORTED", label: "Reported", color: "#64748B" },
  { key: "UNDER_REVIEW", label: "Review", color: "#1D4ED8" },
  { key: "ASSIGNED", label: "Assigned", color: "#4F46E5" },
  { key: "IN_PROGRESS", label: "Active", color: "#D97706" },
  { key: "RESOLVED_PENDING_CONFIRMATION", label: "Confirm", color: "#0D9488" },
  { key: "REOPENED", label: "Reopened", color: "#E11D48" },
  { key: "CLOSED", label: "Closed", color: "#16A34A" },
];

function AnimatedStatTile({ title, value, subtitle, icon: Icon, tone, delay = 0 }) {
  const toneClasses = {
    navy: "bg-slate-100 text-civic-navy border-slate-200",
    blue: "bg-blue-50 text-civic-blue border-blue-200",
    orange: "bg-orange-50 text-orange-700 border-orange-200",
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

export function CitizenDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [myComplaints, setMyComplaints] = useState([]);
  const [nearbyComplaints, setNearbyComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [dashRes, listRes, nearbyRes] = await Promise.all([
        analyticsApi.citizenDashboard(),
        complaintsApi.list({ page_size: 100 }),
        complaintsApi.nearby({ radius: 10000 }).catch(() => ({ results: [] })),
      ]);
      setData(dashRes);
      setMyComplaints(listRes?.results || []);
      setNearbyComplaints(nearbyRes?.results || []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load citizen dashboard."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const summary = data?.summary || {};

  const statusMetrics = useMemo(() => {
    const counts = {};
    STATUS_CHART_ORDER.forEach((s) => {
      counts[s.key] = 0;
    });
    myComplaints.forEach((c) => {
      counts[c.status] = (counts[c.status] || 0) + 1;
    });

    const pendingCount = (counts.REPORTED || 0) + (counts.UNDER_REVIEW || 0);
    const inProgressCount =
      (counts.ASSIGNED || 0) + (counts.IN_PROGRESS || 0) + (counts.REOPENED || 0);
    const awaitingConfirmList = myComplaints.filter(
      (c) => c.status === "RESOLVED_PENDING_CONFIRMATION"
    );

    const chartData = STATUS_CHART_ORDER.map((s) => ({
      name: s.label,
      count: counts[s.key] || 0,
      color: s.color,
    }));

    return {
      pendingCount,
      inProgressCount,
      awaitingConfirmList,
      chartData,
    };
  }, [myComplaints]);

  const mapCenter = useMemo(() => {
    if (nearbyComplaints.length > 0) {
      const first = nearbyComplaints[0];
      const lat = Number(first.latitude);
      const lng = Number(first.longitude);
      if (!Number.isNaN(lat) && !Number.isNaN(lng)) return [lat, lng];
    }
    return [12.9716, 77.5946];
  }, [nearbyComplaints]);

  return (
    <AppLayout
      title="Citizen Accountability Dashboard"
      subtitle="Track your submitted civic issues, resolution confirmations, and neighborhood impact"
    >
      {/* Welcome Banner */}
      <Card padding="lg" className="mb-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-civic-sky px-3 py-1 caption-3 text-civic-blue">
              <ShieldCheck className="h-4 w-4" weight="fill" />
              <span>
                {user?.ward ? `Ward: ${user.ward}` : "Verified citizen workspace"}
              </span>
            </div>
            <h2 className="heading-5 mt-3 text-slate-900">
              Welcome back, {user?.full_name || user?.username}
            </h2>
            <p className="body-6 mt-1 text-slate-600">
              Report new hazards with coordinates, monitor live municipal SLAs, and
              confirm completed neighborhood repairs.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            <Link to="/citizen/report">
              <Button variant="primary" size="md" icon={FilePlus}>
                Report new issue
              </Button>
            </Link>
            <Link to="/map">
              <Button variant="secondary" size="md" icon={MapPin}>
                Verify nearby issues
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      {loading ? (
        <div className="space-y-6">
          <StatCardSkeleton count={4} />
          <TableSkeleton rows={4} columns={5} />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Animated Statistics */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <AnimatedStatTile
              title="Total submitted"
              value={summary.total_complaints ?? 0}
              subtitle={`${data?.community_verifications_given ?? 0} community verifications`}
              icon={ClipboardText}
              tone="navy"
              delay={0}
            />
            <AnimatedStatTile
              title="Pending triage"
              value={statusMetrics.pendingCount}
              subtitle="Reported or under department review"
              icon={Clock}
              tone="blue"
              delay={0.05}
            />
            <AnimatedStatTile
              title="In progress"
              value={statusMetrics.inProgressCount}
              subtitle={`${data?.awaiting_confirmation ?? 0} awaiting your confirmation`}
              icon={ListChecks}
              tone="orange"
              delay={0.1}
            />
            <AnimatedStatTile
              title="Resolved"
              value={summary.resolved_complaints ?? 0}
              subtitle={`${summary.closed_complaints ?? 0} closed (${summary.resolution_rate_percent ?? 0}% rate)`}
              icon={CheckCircle}
              tone="green"
              delay={0.15}
            />
          </div>

          {/* Action Required: Complaints Awaiting Citizen Confirmation */}
          {(data?.awaiting_confirmation > 0 ||
            statusMetrics.awaitingConfirmList.length > 0) && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: CIVIC_EASE }}
              className="rounded-2xl border border-teal-300 bg-teal-50 p-6 shadow-card"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="rounded-lg border border-teal-200 bg-white p-2 text-teal-700 shrink-0">
                    <WarningOctagon className="h-5 w-5" weight="fill" />
                  </div>
                  <div>
                    <h3 className="title-3 text-teal-950">
                      Action required: {data?.awaiting_confirmation ?? statusMetrics.awaitingConfirmList.length} complaint(s) awaiting your confirmation
                    </h3>
                    <p className="body-6 mt-1 text-teal-900">
                      Municipal authorities submitted resolution evidence. Review the repair
                      to confirm closure or reopen the issue if unresolved.
                    </p>
                  </div>
                </div>
                <Link to="/citizen/complaints?status=RESOLVED_PENDING_CONFIRMATION">
                  <Button variant="secondary" size="sm" iconRight={ArrowRight}>
                    Review queue
                  </Button>
                </Link>
              </div>

              {statusMetrics.awaitingConfirmList.length > 0 && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {statusMetrics.awaitingConfirmList.slice(0, 4).map((item) => (
                    <Link
                      key={item.id}
                      to={`/complaints/${item.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-teal-200 bg-white p-3 transition duration-hover ease-civic hover:border-teal-500 hover:shadow-card civic-focus"
                    >
                      <div className="min-w-0">
                        <span className="font-mono caption-3 text-civic-navy">
                          {item.reference_id}
                        </span>
                        <p className="title-4 mt-0.5 truncate text-slate-900">
                          {item.title}
                        </p>
                        <p className="caption-5 truncate text-slate-500">
                          {item.address}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-2 button-xsm text-white shrink-0">
                        <span>Verify</span>
                        <ArrowRight className="h-3.5 w-3.5" weight="bold" />
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* Charts Row */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card padding="lg">
              <CardHeader
                title="Complaint status breakdown"
                subtitle="Live distribution across lifecycle stages"
              />
              {myComplaints.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    title="No complaints yet"
                    description="Submit your first civic report to view lifecycle stage distributions."
                  />
                </div>
              ) : (
                <div className="mt-4 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={statusMetrics.chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip content={<ChartTooltip />} />
                      <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                        {statusMetrics.chartData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card padding="lg">
              <CardHeader
                title="Priority level distribution"
                subtitle="Impact scores assigned by the 5 factor engine"
              />
              {!summary.total_complaints ? (
                <div className="mt-4">
                  <EmptyState
                    title="No priority scores recorded"
                    description="Priority breakdowns appear here after your first report is scored."
                  />
                </div>
              ) : (
                <div className="mt-4 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data?.priority_distribution || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="priority" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip content={<ChartTooltip />} />
                      <Bar dataKey="count" radius={[6, 6, 0, 0]}>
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
              )}
            </Card>
          </div>

          {/* Nearby Public Issues Map Preview */}
          <Card padding="lg">
            <CardHeader
              title="Nearby public issues map preview"
              subtitle={`${nearbyComplaints.length} active civic report(s) plotted by priority level`}
              action={
                <Link to="/map">
                  <Button variant="secondary" size="sm" iconRight={ArrowRight}>
                    Open full map
                  </Button>
                </Link>
              }
            />
            <div className="mt-4">
              <CivicMap
                complaints={nearbyComplaints}
                center={mapCenter}
                zoom={12}
                height="320px"
              />
            </div>
          </Card>

          {/* Recent Submissions */}
          <Card padding="lg">
            <CardHeader
              title="Recent complaints"
              subtitle="Your latest 5 civic reports and current status"
              action={
                <Link
                  to="/citizen/complaints"
                  className="inline-flex items-center gap-1 button-sm text-civic-blue hover:underline civic-focus rounded"
                >
                  <span>View all</span>
                  <ArrowRight className="h-4 w-4" weight="bold" />
                </Link>
              }
            />

            {!data?.recent_complaints?.length ? (
              <div className="mt-4">
                <EmptyState
                  title="You have not submitted any complaints yet"
                  description="Report a neighborhood hazard to start tracking SLA accountability."
                  action={
                    <Link to="/citizen/report">
                      <Button variant="primary" size="sm" icon={FilePlus}>
                        Report first issue
                      </Button>
                    </Link>
                  }
                />
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="mt-4 hidden overflow-hidden rounded-xl border border-slate-200 md:block">
                  <table className="w-full text-left">
                    <thead className="bg-civic-subtle caption-3 uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Reference</th>
                        <th className="px-4 py-3">Issue title</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Priority</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Submitted</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {data.recent_complaints.map((c) => (
                        <tr
                          key={c.id}
                          className="transition duration-hover ease-civic hover:bg-slate-50"
                        >
                          <td className="px-4 py-3 font-mono caption-3 text-civic-navy">
                            <Link
                              to={`/complaints/${c.id}`}
                              className="hover:underline civic-focus rounded"
                            >
                              {c.reference_id}
                            </Link>
                          </td>
                          <td className="px-4 py-3 body-5 text-slate-900">
                            <Link
                              to={`/complaints/${c.id}`}
                              className="hover:text-civic-blue civic-focus rounded"
                            >
                              {c.title}
                            </Link>
                          </td>
                          <td className="px-4 py-3 caption-4 text-slate-600">
                            {c.category__name}
                          </td>
                          <td className="px-4 py-3">
                            <PriorityBadge
                              level={c.priority_level}
                              score={c.priority_score}
                            />
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={c.status} />
                          </td>
                          <td className="px-4 py-3 caption-5 text-slate-500">
                            {formatDateTime(c.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="mt-4 space-y-3 md:hidden">
                  {data.recent_complaints.map((c) => (
                    <Link
                      key={c.id}
                      to={`/complaints/${c.id}`}
                      className="block rounded-xl border border-slate-200 bg-white p-4 shadow-card transition duration-hover ease-civic hover:border-civic-blue"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono caption-3 text-civic-navy">
                          {c.reference_id}
                        </span>
                        <PriorityBadge
                          level={c.priority_level}
                          score={c.priority_score}
                        />
                      </div>
                      <p className="title-4 mt-2 text-slate-900">{c.title}</p>
                      <p className="caption-5 mt-1 text-slate-500">
                        {c.category__name}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <StatusBadge status={c.status} />
                        <span className="caption-5 text-slate-500">
                          {formatDateTime(c.created_at)}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </>
            )}
          </Card>
        </div>
      )}
    </AppLayout>
  );
}
