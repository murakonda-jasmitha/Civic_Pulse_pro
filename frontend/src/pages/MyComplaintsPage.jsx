import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FilePlus2, Search } from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Pagination } from "../components/Pagination";
import { OverdueBadge, PriorityBadge, StatusBadge } from "../components/StatusBadge";
import { getApiErrorMessage } from "../services/api";
import { complaintsApi } from "../services/civicService";
import { formatDateTime, formatRelativeDeadline } from "../utils/formatters";

export function MyComplaintsPage() {
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { page };
      if (statusFilter) params.status = statusFilter;
      if (search.trim()) params.search = search.trim();
      const res = await complaintsApi.list(params);
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load your complaints."));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AppLayout
      title="My Civic Complaints"
      subtitle="Monitor live SLA timers, department assignments, and confirm completed resolutions"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search ref, title, address..."
              className="rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-civic-blue focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Statuses</option>
            <option value="REPORTED">Reported</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED_PENDING_CONFIRMATION">Awaiting Confirmation</option>
            <option value="REOPENED">Reopened</option>
            <option value="CLOSED">Closed</option>
          </select>
        </div>

        <Link
          to="/citizen/report"
          className="inline-flex items-center gap-2 rounded-lg bg-civic-navy px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <FilePlus2 className="h-4 w-4" />
          Report Issue
        </Link>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingSpinner />
      ) : !data?.results?.length ? (
        <EmptyState
          title="No complaints match your filter"
          description="Submit a new civic complaint or adjust your search criteria."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Issue</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">SLA Status</th>
                  <th className="px-4 py-3">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.results.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-civic-navy">
                      <Link to={`/complaints/${c.id}`} className="hover:underline">
                        {c.reference_id}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/complaints/${c.id}`}
                        className="font-medium text-slate-900 hover:text-civic-blue"
                      >
                        {c.title}
                      </Link>
                      <p className="text-xs text-slate-500">{c.address}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {c.department_name}
                    </td>
                    <td className="px-4 py-3">
                      <PriorityBadge
                        level={c.effective_priority_level}
                        score={c.priority_score}
                        overridden={c.is_priority_overridden}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1 items-start">
                        <StatusBadge status={c.status} />
                        <OverdueBadge isOverdue={c.is_overdue} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatRelativeDeadline(c.sla_deadline, c.status)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(c.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={data.current_page}
            totalPages={data.total_pages}
            totalCount={data.count}
            onPageChange={setPage}
          />
        </div>
      )}
    </AppLayout>
  );
}
