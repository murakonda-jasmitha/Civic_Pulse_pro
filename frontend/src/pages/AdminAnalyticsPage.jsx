import React, { useCallback, useEffect, useState } from "react";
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
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { StatCard } from "../components/StatCard";
import { getApiErrorMessage } from "../services/api";
import { analyticsApi, metaApi } from "../services/civicService";

const PRIORITY_COLORS = {
  CRITICAL: "#DC2626",
  HIGH: "#EA580C",
  MEDIUM: "#D97706",
  LOW: "#64748B",
};

export function AdminAnalyticsPage() {
  const [categories, setCategories] = useState([]);
  const [filters, setFilters] = useState({
    start_date: "",
    end_date: "",
    category: "",
  });
  const [dash, setDash] = useState(null);
  const [catData, setCatData] = useState([]);
  const [deptData, setDeptData] = useState([]);
  const [trendData, setTrendData] = useState([]);
  const [wardData, setWardData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    metaApi.getCategories().then(setCategories).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (filters.start_date) params.start_date = filters.start_date;
      if (filters.end_date) params.end_date = filters.end_date;
      if (filters.category) params.category = filters.category;

      const [d, cats, depts, trends, wards] = await Promise.all([
        analyticsApi.adminDashboard(params),
        analyticsApi.categories(params),
        analyticsApi.departments(params),
        analyticsApi.trends(params),
        analyticsApi.wards(params),
      ]);
      setDash(d);
      setCatData(cats.results || []);
      setDeptData(depts.results || []);
      setTrendData(trends.results || []);
      setWardData(wards.results || []);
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

  return (
    <AppLayout
      title="Civic Analytics & Hotspot Intelligence"
      subtitle="Live database-driven visualizations across categories, departments, wards, and monthly trends"
    >
      <div className="mb-6 flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <label className="block text-xs font-semibold uppercase text-slate-500">
            From Date
          </label>
          <input
            type="date"
            value={filters.start_date}
            onChange={(e) => setFilters({ ...filters, start_date: e.target.value })}
            className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase text-slate-500">
            To Date
          </label>
          <input
            type="date"
            value={filters.end_date}
            onChange={(e) => setFilters({ ...filters, end_date: e.target.value })}
            className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase text-slate-500">
            Category
          </label>
          <select
            value={filters.category}
            onChange={(e) => setFilters({ ...filters, category: e.target.value })}
            className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => setFilters({ start_date: "", end_date: "", category: "" })}
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          Reset Filters
        </button>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard title="Total" value={summary.total_complaints ?? 0} tone="navy" />
            <StatCard title="Open" value={summary.open_complaints ?? 0} tone="blue" />
            <StatCard title="Resolved" value={summary.resolved_complaints ?? 0} tone="green" />
            <StatCard title="Critical" value={summary.critical_complaints ?? 0} tone="red" />
            <StatCard
              title="Overdue / Avg Hrs"
              value={`${summary.overdue_complaints ?? 0} / ${summary.average_resolution_hours ?? 0}h`}
              tone="orange"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Department Performance */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">
                Department-Wise Complaints (Open vs Resolved)
              </h2>
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={deptData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="open" name="Open" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="resolved" name="Resolved" fill="#16A34A" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="overdue" name="Overdue" fill="#DC2626" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Priority Distribution */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">
                Priority Level Distribution
              </h2>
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
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Category Distribution */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">
                Category-Wise Distribution
              </h2>
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={catData} layout="vertical" margin={{ left: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis
                      type="category"
                      dataKey="category"
                      width={150}
                      tick={{ fontSize: 11 }}
                    />
                    <Tooltip />
                    <Bar dataKey="total" name="Total Issues" fill="#0F2544" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Monthly Trends */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">
                Monthly Complaint &amp; Resolution Trends
              </h2>
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="reported" name="Reported" stroke="#1D4ED8" strokeWidth={2} />
                    <Line type="monotone" dataKey="resolved" name="Resolved" stroke="#16A34A" strokeWidth={2} />
                    <Line type="monotone" dataKey="critical" name="Critical" stroke="#DC2626" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Ward-wise Distribution */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Ward-Wise Issue Hotspot Distribution
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Ward / Locality</th>
                    <th className="px-5 py-3">Total</th>
                    <th className="px-5 py-3">Open</th>
                    <th className="px-5 py-3">Resolved</th>
                    <th className="px-5 py-3">Critical</th>
                    <th className="px-5 py-3">Overdue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {wardData.map((w) => (
                    <tr key={w.ward} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-medium text-slate-900">{w.ward}</td>
                      <td className="px-5 py-3 font-mono text-xs">{w.total}</td>
                      <td className="px-5 py-3 font-mono text-xs">{w.open}</td>
                      <td className="px-5 py-3 font-mono text-xs text-emerald-700">{w.resolved}</td>
                      <td className="px-5 py-3 font-mono text-xs text-red-700">{w.critical}</td>
                      <td className="px-5 py-3 font-mono text-xs text-orange-700">{w.overdue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
