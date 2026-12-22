import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  ShieldAlert,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppLayout } from "../components/AppLayout";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { StatCard } from "../components/StatCard";
import { OverdueBadge, PriorityBadge, StatusBadge } from "../components/StatusBadge";
import { getApiErrorMessage } from "../services/api";
import { analyticsApi, complaintsApi } from "../services/civicService";
import { formatRelativeDeadline } from "../utils/formatters";

export function AuthorityDashboardPage() {
  const [dash, setDash] = useState(null);
  const [overdueList, setOverdueList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [slaMsg, setSlaMsg] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [d, o] = await Promise.all([
        analyticsApi.authorityDashboard(),
        complaintsApi.overdue(),
      ]);
      setDash(d);
      setOverdueList(o.results || []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load authority dashboard."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRunSlaCheck = async () => {
    setSlaMsg("");
    try {
      const res = await complaintsApi.runSlaCheck();
      setSlaMsg(
        `SLA Check complete: ${res.overdue_count} overdue, ${res.escalations_created} new escalation(s).`
      );
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const summary = dash?.summary || {};

  return (
    <AppLayout
      title="Municipal Authority Dashboard"
      subtitle="Department triage queue, SLA compliance monitor, and priority distribution"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/authority/complaints"
          className="rounded-lg bg-civic-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Open Department Queue
        </Link>
        <button
          type="button"
          onClick={handleRunSlaCheck}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Clock className="h-4 w-4 text-orange-600" />
          Run SLA Overdue Check
        </button>
      </div>

      <ErrorBanner message={error} onRetry={load} />
      {slaMsg && (
        <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-blue-800">
          {slaMsg}
        </div>
      )}

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Department Open Issues"
              value={summary.open_complaints ?? 0}
              subtitle={`${dash?.assigned_to_me ?? 0} assigned directly to you`}
              icon={ClipboardList}
              tone="navy"
            />
            <StatCard
              title="Critical Priority"
              value={summary.critical_complaints ?? 0}
              subtitle="Requires 24h SLA turnaround"
              icon={ShieldAlert}
              tone="red"
            />
            <StatCard
              title="Overdue SLA"
              value={summary.overdue_complaints ?? 0}
              subtitle={`${dash?.active_escalations ?? 0} active escalations`}
              icon={AlertTriangle}
              tone="orange"
            />
            <StatCard
              title="Resolved"
              value={summary.resolved_complaints ?? 0}
              subtitle={`Avg ${summary.average_resolution_hours ?? 0}h resolution`}
              icon={CheckCircle2}
              tone="green"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">
                Department Priority Distribution
              </h2>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dash?.priority_distribution || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="priority" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#1D4ED8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Overdue SLA Alerts ({overdueList.length})
                </h2>
                <Link
                  to="/authority/complaints"
                  className="text-xs font-semibold text-civic-blue hover:underline"
                >
                  Manage All →
                </Link>
              </div>
              {overdueList.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  No active overdue complaints in your department.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5 max-h-64 overflow-y-auto">
                  {overdueList.map((c) => (
                    <Link
                      key={c.id}
                      to={`/complaints/${c.id}`}
                      className="block rounded-lg border border-red-200 bg-red-50/40 p-3 hover:bg-red-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-civic-navy">
                          {c.reference_id}
                        </span>
                        <OverdueBadge isOverdue />
                      </div>
                      <p className="mt-1 text-sm font-medium text-slate-900">
                        {c.title}
                      </p>
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <PriorityBadge
                          level={c.effective_priority_level}
                          score={c.priority_score}
                        />
                        <StatusBadge status={c.status} />
                        <span className="font-medium text-red-700">
                          {formatRelativeDeadline(c.sla_deadline, c.status)}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
