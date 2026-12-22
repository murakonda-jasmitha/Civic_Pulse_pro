import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  FilePlus2,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { StatCard } from "../components/StatCard";
import { PriorityBadge, StatusBadge } from "../components/StatusBadge";
import { getApiErrorMessage } from "../services/api";
import { analyticsApi } from "../services/civicService";
import { formatDateTime } from "../utils/formatters";

export function CitizenDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await analyticsApi.citizenDashboard();
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load citizen dashboard."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const summary = data?.summary || {};

  return (
    <AppLayout
      title="Citizen Accountability Dashboard"
      subtitle="Track your submitted civic issues, resolution confirmations, and community impact"
    >
      <div className="mb-6 flex flex-wrap gap-3">
        <Link
          to="/citizen/report"
          className="inline-flex items-center gap-2 rounded-lg bg-civic-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <FilePlus2 className="h-4 w-4" />
          Report New Issue
        </Link>
        <Link
          to="/map"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <MapPin className="h-4 w-4 text-civic-blue" />
          Verify Nearby Issues
        </Link>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingSpinner />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Total Submitted"
              value={summary.total_complaints ?? 0}
              subtitle={`${summary.open_complaints ?? 0} currently active`}
              icon={ClipboardList}
              tone="navy"
            />
            <StatCard
              title="Awaiting Your Confirmation"
              value={data?.awaiting_confirmation ?? 0}
              subtitle="Review authority resolution evidence"
              icon={ShieldCheck}
              tone="orange"
            />
            <StatCard
              title="Closed & Confirmed"
              value={summary.closed_complaints ?? 0}
              subtitle={`${summary.resolution_rate_percent ?? 0}% resolution rate`}
              icon={CheckCircle2}
              tone="green"
            />
            <StatCard
              title="Community Verifications"
              value={data?.community_verifications_given ?? 0}
              subtitle="Neighborhood issues corroborated"
              icon={AlertTriangle}
              tone="blue"
            />
          </div>

          <div className="mt-8 rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Recent Submissions
              </h2>
              <Link
                to="/citizen/complaints"
                className="text-xs font-semibold text-civic-blue hover:underline"
              >
                View All →
              </Link>
            </div>

            {!data?.recent_complaints?.length ? (
              <div className="p-8 text-center text-sm text-slate-500">
                You have not submitted any complaints yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Reference</th>
                      <th className="px-5 py-3">Issue Title</th>
                      <th className="px-5 py-3">Category</th>
                      <th className="px-5 py-3">Priority</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Submitted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recent_complaints.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-mono text-xs font-semibold text-civic-navy">
                          <Link
                            to={`/complaints/${c.id}`}
                            className="hover:underline"
                          >
                            {c.reference_id}
                          </Link>
                        </td>
                        <td className="px-5 py-3 font-medium text-slate-900">
                          <Link
                            to={`/complaints/${c.id}`}
                            className="hover:text-civic-blue"
                          >
                            {c.title}
                          </Link>
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-600">
                          {c.category__name}
                        </td>
                        <td className="px-5 py-3">
                          <PriorityBadge
                            level={c.priority_level}
                            score={c.priority_score}
                          />
                        </td>
                        <td className="px-5 py-3">
                          <StatusBadge status={c.status} />
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {formatDateTime(c.created_at)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </AppLayout>
  );
}
