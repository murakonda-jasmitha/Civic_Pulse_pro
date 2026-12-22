import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { Pagination } from "../components/Pagination";
import { OverdueBadge, PriorityBadge, StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../services/api";
import { complaintsApi, metaApi } from "../services/civicService";
import { formatRelativeDeadline } from "../utils/formatters";

export function AuthorityComplaintsPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    category: "",
    effective_priority: "",
    is_overdue: "",
    assigned_to_me: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    metaApi.getCategories().then(setCategories).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { page, ordering: "-priority_score,-created_at" };
      if (filters.search.trim()) params.search = filters.search.trim();
      if (filters.status) params.status = filters.status;
      if (filters.category) params.category = filters.category;
      if (filters.effective_priority)
        params.effective_priority = filters.effective_priority;
      if (filters.is_overdue) params.is_overdue = filters.is_overdue;
      if (filters.assigned_to_me) params.assigned_to_me = "true";

      const res = await complaintsApi.list(params);
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load complaints queue."));
    } finally {
      setLoading(false);
    }
  }, [page, filters]);

  useEffect(() => {
    load();
  }, [load]);

  const updateFilter = (k, v) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, [k]: v }));
  };

  return (
    <AppLayout
      title={user?.role === "ADMIN" ? "City-Wide Complaint Registry" : "Department Complaint Queue"}
      subtitle="Sorted by explainable impact priority score; click any issue to assign, update status, or upload resolution evidence"
    >
      <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => updateFilter("search", e.target.value)}
            placeholder="Search reference, title, ward, address..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={filters.category}
          onChange={(e) => updateFilter("category", e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={filters.effective_priority}
          onChange={(e) => updateFilter("effective_priority", e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Priorities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>
        <select
          value={filters.status}
          onChange={(e) => updateFilter("status", e.target.value)}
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
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={filters.is_overdue === "true"}
              onChange={(e) =>
                updateFilter("is_overdue", e.target.checked ? "true" : "")
              }
            />
            Overdue
          </label>
          {user?.role === "AUTHORITY" && (
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={filters.assigned_to_me}
                onChange={(e) => updateFilter("assigned_to_me", e.target.checked)}
              />
              Mine
            </label>
          )}
        </div>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingSpinner />
      ) : !data?.results?.length ? (
        <EmptyState
          title="No matching complaints"
          description="Try clearing filters to view all active complaints."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">Issue &amp; Location</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Officer</th>
                  <th className="px-4 py-3">SLA</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.results.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-civic-navy">
                      {c.reference_id}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{c.title}</p>
                      <p className="text-xs text-slate-500">
                        {c.ward || c.address} · {c.verifications_count} verifications
                      </p>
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
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge status={c.status} />
                        <OverdueBadge isOverdue={c.is_overdue} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {c.assigned_authority_name || "Unassigned"}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatRelativeDeadline(c.sla_deadline, c.status)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/complaints/${c.id}`}
                        className="inline-block rounded-lg border border-civic-blue px-3 py-1.5 text-xs font-semibold text-civic-blue hover:bg-blue-50"
                      >
                        Manage
                      </Link>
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
