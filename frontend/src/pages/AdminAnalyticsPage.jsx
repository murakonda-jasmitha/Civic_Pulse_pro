import React, { useCallback, useEffect, useMemo, useState } from "react";
import { DownloadSimple } from "@phosphor-icons/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner } from "../components/LoadingState";
import { StatCard } from "../components/StatCard";
import {
  Button,
  Card,
  CardHeader,
  StatCardSkeleton,
  TableSkeleton,
} from "../components/ui";
import { useToast } from "../context/ToastContext";
import { getApiErrorMessage } from "../services/api";
import { analyticsApi, complaintsApi, metaApi } from "../services/civicService";
import { STATUS_META } from "../utils/formatters";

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

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-floating">
      {label && <p className="caption-3 text-slate-900">{label}</p>}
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

export function AdminAnalyticsPage() {
  const toast = useToast();
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [filters, setFilters] = useState({
    start_date: "",
    end_date: "",
    category: "",
    department: "",
  });

  const [dash, setDash] = useState(null);
  const [catData, setCatData] = useState([]);
  const [deptData, setDeptData] = useState([]);
  const [trendData, setTrendData] = useState([]);
  const [wardData, setWardData] = useState([]);
  const [complaintsSample, setComplaintsSample] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      metaApi.getCategories().catch(() => []),
      metaApi.getDepartments().catch(() => []),
    ]).then(([cats, depts]) => {
      setCategories(cats);
      setDepartments(depts);
    });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (filters.start_date) params.start_date = filters.start_date;
      if (filters.end_date) params.end_date = filters.end_date;
      if (filters.category) params.category = filters.category;
      if (filters.department) params.department = filters.department;

      const listParams = { page_size: 100 };
      if (filters.category) listParams.category = filters.category;
      if (filters.department) listParams.department = filters.department;

      const [d, cats, depts, trends, wards, compRes] = await Promise.all([
        analyticsApi.adminDashboard(params),
        analyticsApi.categories(params),
        analyticsApi.departments(params),
        analyticsApi.trends(params),
        analyticsApi.wards(params),
        complaintsApi.list(listParams).catch(() => ({ results: [] })),
      ]);
      setDash(d);
      setCatData(cats.results || []);
      setDeptData(depts.results || []);
      setTrendData(trends.results || []);
      setWardData(wards.results || []);
      setComplaintsSample(compRes?.results || []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load civic analytics."));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const summary = dash?.summary || {};

  const statusDistribution = useMemo(() => {
    const counts = {};
    Object.keys(STATUS_META).forEach((k) => {
      counts[k] = 0;
    });
    complaintsSample.forEach((c) => {
      if (filters.start_date && c.created_at.slice(0, 10) < filters.start_date) {
        return;
      }
      if (filters.end_date && c.created_at.slice(0, 10) > filters.end_date) {
        return;
      }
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
  }, [complaintsSample, filters.start_date, filters.end_date]);

  const handleExportCsv = () => {
    const rows = [
      ["Section", "Name", "Total", "Open", "Resolved", "Overdue", "Critical", "AvgHours"],
      ...deptData.map((d) => [
        "Department",
        d.department,
        d.total,
        d.open,
        d.resolved,
        d.overdue,
        "",
        d.avg_resolution_hours,
      ]),
      ...catData.map((c) => [
        "Category",
        c.category,
        c.total,
        c.open,
        c.resolved,
        "",
        "",
        "",
      ]),
      ...wardData.map((w) => [
        "Ward",
        w.ward,
        w.total,
        w.open,
        w.resolved,
        w.overdue,
        w.critical,
        "",
      ]),
    ];

    const csvContent = rows
      .map((r) =>
        r.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `civicpulse-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Analytics summary exported to CSV.", "Export complete");
  };

  return (
    <AppLayout
      title="Civic Analytics and Hotspot Intelligence"
      subtitle="Database driven aggregations across categories, departments, wards, status stages, and monthly trends"
    >
      {/* Filters & Export */}
      <Card padding="md" className="mb-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="caption-3 block uppercase text-slate-500">
                From date
              </label>
              <input
                type="date"
                value={filters.start_date}
                onChange={(e) =>
                  setFilters({ ...filters, start_date: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
              />
            </div>
            <div>
              <label className="caption-3 block uppercase text-slate-500">
                To date
              </label>
              <input
                type="date"
                value={filters.end_date}
                onChange={(e) =>
                  setFilters({ ...filters, end_date: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
              />
            </div>
            <div>
              <label className="caption-3 block uppercase text-slate-500">
                Department
              </label>
              <select
                value={filters.department}
                onChange={(e) =>
                  setFilters({ ...filters, department: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6"
              >
                <option value="">All departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="caption-3 block uppercase text-slate-500">
                Category
              </label>
              <select
                value={filters.category}
                onChange={(e) =>
                  setFilters({ ...filters, category: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6"
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                setFilters({
                  start_date: "",
                  end_date: "",
                  category: "",
                  department: "",
                })
              }
            >
              Reset filters
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              icon={DownloadSimple}
              disabled={loading}
              onClick={handleExportCsv}
            >
              Export CSV
            </Button>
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
          <StatCardSkeleton count={5} />
          <TableSkeleton rows={5} columns={6} />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard
              title="Total"
              value={summary.total_complaints ?? 0}
              tone="navy"
            />
            <StatCard
              title="Open"
              value={summary.open_complaints ?? 0}
              tone="blue"
            />
            <StatCard
              title="Resolved"
              value={summary.resolved_complaints ?? 0}
              subtitle={`${summary.resolution_rate_percent ?? 0}% rate`}
              tone="green"
            />
            <StatCard
              title="Critical"
              value={summary.critical_complaints ?? 0}
              tone="red"
            />
            <StatCard
              title="Overdue / Avg hrs"
              value={`${summary.overdue_complaints ?? 0} / ${summary.average_resolution_hours ?? 0}h`}
              tone="orange"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Department Performance */}
            <Card padding="lg">
              <CardHeader
                title="Department performance"
                subtitle="Open, resolved, and overdue complaints by unit"
              />
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={deptData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip content={<ChartTooltip />} />
                    <Legend />
                    <Bar dataKey="open" name="Open" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="resolved" name="Resolved" fill="#16A34A" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="overdue" name="Overdue" fill="#DC2626" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {/* Priority Distribution */}
            <Card padding="lg">
              <CardHeader
                title="Priority distribution"
                subtitle="Effective priority tier share across matching issues"
              />
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={dash?.priority_distribution || []}
                      dataKey="count"
                      nameKey="priority"
                      cx="50%"
                      cy="50%"
                      outerRadius={95}
                      label
                    >
                      {(dash?.priority_distribution || []).map((entry) => (
                        <Cell
                          key={entry.priority}
                          fill={PRIORITY_COLORS[entry.priority] || "#64748B"}
                        />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {/* Status Distribution */}
            <Card padding="lg">
              <CardHeader
                title="Status distribution"
                subtitle="Lifecycle stage counts across filtered records"
              />
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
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

            {/* Monthly Trends */}
            <Card padding="lg">
              <CardHeader
                title="Monthly complaint and resolution trends"
                subtitle="Note: backend aggregates trends monthly (weekly granularity is not exposed by API)"
              />
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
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
            </Card>
          </div>

          {/* Category & Resolution Turnaround */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card padding="lg">
              <CardHeader
                title="Category distribution"
                subtitle="Total issue volume per category"
              />
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={catData} layout="vertical" margin={{ left: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis
                      type="category"
                      dataKey="category"
                      width={150}
                      tick={{ fontSize: 11 }}
                    />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar
                      dataKey="total"
                      name="Total issues"
                      fill="#0F2544"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card padding="lg">
              <CardHeader
                title="Resolution turnaround by department"
                subtitle="Average resolution hours across completed department tickets"
              />
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={deptData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar
                      dataKey="avg_resolution_hours"
                      name="Avg hours"
                      fill="#0D9488"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Ward-wise Distribution */}
          <Card padding="lg">
            <CardHeader
              title="Ward wise issue hotspot distribution"
              subtitle="Geographic concentration of active, resolved, critical, and overdue issues"
            />
            {wardData.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="No ward data matching filters"
                  description="Clear filters to inspect ward level complaint distribution."
                />
              </div>
            ) : (
              <>
                <div className="mt-4 hidden overflow-hidden rounded-xl border border-slate-200 md:block">
                  <table className="w-full text-left">
                    <thead className="bg-civic-subtle caption-3 uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Ward or locality</th>
                        <th className="px-4 py-3">Total</th>
                        <th className="px-4 py-3">Open</th>
                        <th className="px-4 py-3">Resolved</th>
                        <th className="px-4 py-3">Critical</th>
                        <th className="px-4 py-3">Overdue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {wardData.map((w) => (
                        <tr key={w.ward} className="hover:bg-slate-50">
                          <td className="px-4 py-3 body-4 text-slate-900">{w.ward}</td>
                          <td className="px-4 py-3 font-mono caption-4">{w.total}</td>
                          <td className="px-4 py-3 font-mono caption-4">{w.open}</td>
                          <td className="px-4 py-3 font-mono caption-4 text-emerald-700">
                            {w.resolved}
                          </td>
                          <td className="px-4 py-3 font-mono caption-4 text-red-700">
                            {w.critical}
                          </td>
                          <td className="px-4 py-3 font-mono caption-4 text-orange-700">
                            {w.overdue}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 space-y-2 md:hidden">
                  {wardData.map((w) => (
                    <div
                      key={w.ward}
                      className="rounded-xl border border-slate-200 bg-civic-subtle p-3"
                    >
                      <p className="title-4 text-slate-900">{w.ward}</p>
                      <div className="mt-2 grid grid-cols-5 gap-1 rounded-lg border border-slate-200 bg-white p-2 text-center caption-5">
                        <div>
                          <span className="block text-slate-500">Tot</span>
                          <strong className="font-mono">{w.total}</strong>
                        </div>
                        <div>
                          <span className="block text-slate-500">Open</span>
                          <strong className="font-mono">{w.open}</strong>
                        </div>
                        <div>
                          <span className="block text-slate-500">Res</span>
                          <strong className="font-mono text-emerald-700">
                            {w.resolved}
                          </strong>
                        </div>
                        <div>
                          <span className="block text-slate-500">Crit</span>
                          <strong className="font-mono text-red-700">
                            {w.critical}
                          </strong>
                        </div>
                        <div>
                          <span className="block text-slate-500">Over</span>
                          <strong className="font-mono text-orange-700">
                            {w.overdue}
                          </strong>
                        </div>
                      </div>
                    </div>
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
