import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  FilePlus,
  Funnel,
  MagnifyingGlass,
  MapPin,
  WarningOctagon,
} from "@phosphor-icons/react";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner } from "../components/LoadingState";
import { Pagination } from "../components/Pagination";
import { OverdueBadge, PriorityBadge, StatusBadge } from "../components/StatusBadge";
import { Button, Card, TableSkeleton } from "../components/ui";
import { getApiErrorMessage } from "../services/api";
import { complaintsApi, metaApi } from "../services/civicService";
import { formatDateTime, formatRelativeDeadline } from "../utils/formatters";

export function MyComplaintsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState(
    () => searchParams.get("status") || ""
  );
  const [categoryFilter, setCategoryFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    metaApi.getCategories().then(setCategories).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { page };
      if (statusFilter) params.status = statusFilter;
      if (categoryFilter) params.category = categoryFilter;
      if (search.trim()) params.search = search.trim();
      const res = await complaintsApi.list(params);
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load your complaints."));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, categoryFilter, search]);

  useEffect(() => {
    load();
  }, [load]);

  const handleStatusChange = (value) => {
    setPage(1);
    setStatusFilter(value);
    if (value) {
      setSearchParams({ status: value });
    } else {
      setSearchParams({});
    }
  };

  const resetFilters = () => {
    setPage(1);
    setSearch("");
    setCategoryFilter("");
    handleStatusChange("");
  };

  const awaitingConfirmationCount = useMemo(
    () =>
      (data?.results || []).filter(
        (c) => c.status === "RESOLVED_PENDING_CONFIRMATION"
      ).length,
    [data?.results]
  );

  const hasFilters = Boolean(search || statusFilter || categoryFilter);

  return (
    <AppLayout
      title="My Civic Complaints"
      subtitle="Monitor live SLA deadlines, department assignments, and confirm completed resolutions"
    >
      {/* Controls & Filters */}
      <Card padding="md" className="mb-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-3">
            <div className="relative">
              <MagnifyingGlass
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                weight="bold"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setPage(1);
                  setSearch(e.target.value);
                }}
                placeholder="Search reference, title, address..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 body-6 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => {
                setPage(1);
                setCategoryFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="">All statuses</option>
              <option value="REPORTED">Reported</option>
              <option value="UNDER_REVIEW">Under Review</option>
              <option value="ASSIGNED">Assigned</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="RESOLVED_PENDING_CONFIRMATION">
                Awaiting Confirmation
              </option>
              <option value="REOPENED">Reopened</option>
              <option value="CLOSED">Closed</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                handleStatusChange(
                  statusFilter === "RESOLVED_PENDING_CONFIRMATION"
                    ? ""
                    : "RESOLVED_PENDING_CONFIRMATION"
                )
              }
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 button-xsm transition duration-hover ease-civic civic-focus ${
                statusFilter === "RESOLVED_PENDING_CONFIRMATION"
                  ? "border-teal-600 bg-teal-600 text-white"
                  : "border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100"
              }`}
            >
              <Funnel className="h-3.5 w-3.5" weight="bold" />
              <span>Awaiting confirmation</span>
            </button>

            {hasFilters && (
              <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
                Clear
              </Button>
            )}

            <Link to="/citizen/report">
              <Button variant="primary" size="sm" icon={FilePlus}>
                Report issue
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      {awaitingConfirmationCount > 0 && statusFilter !== "RESOLVED_PENDING_CONFIRMATION" && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-4 text-teal-950">
          <div className="flex items-center gap-3">
            <WarningOctagon className="h-5 w-5 shrink-0 text-teal-700" weight="fill" />
            <p className="body-5">
              {awaitingConfirmationCount} complaint(s) on this page are awaiting your
              resolution confirmation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleStatusChange("RESOLVED_PENDING_CONFIRMATION")}
            className="rounded-lg border border-teal-300 bg-white px-3 py-1 button-xsm text-teal-800 hover:bg-teal-100 civic-focus"
          >
            Show awaiting confirmation
          </button>
        </div>
      )}

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={6} columns={6} />
      ) : !data?.results?.length ? (
        <EmptyState
          title="No complaints match your filter"
          description="Submit a new civic complaint or clear active filters to view all reports."
          action={
            hasFilters ? (
              <Button type="button" variant="secondary" size="sm" onClick={resetFilters}>
                Clear filters
              </Button>
            ) : (
              <Link to="/citizen/report">
                <Button type="button" variant="primary" size="sm" icon={FilePlus}>
                  Report civic issue
                </Button>
              </Link>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card lg:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-civic-subtle caption-3 uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Issue and location</th>
                    <th className="px-4 py-3">Category and dept</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">SLA timer</th>
                    <th className="px-4 py-3">Submitted</th>
                    <th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.results.map((c) => {
                    const needsConfirm = c.status === "RESOLVED_PENDING_CONFIRMATION";
                    return (
                      <tr
                        key={c.id}
                        className={`transition duration-hover ease-civic ${
                          needsConfirm ? "bg-teal-50/60 hover:bg-teal-50" : "hover:bg-slate-50"
                        }`}
                      >
                        <td className="px-4 py-3 font-mono caption-3 text-civic-navy">
                          <Link
                            to={`/complaints/${c.id}`}
                            className="hover:underline civic-focus rounded"
                          >
                            {c.reference_id}
                          </Link>
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            to={`/complaints/${c.id}`}
                            className="body-4 text-slate-900 hover:text-civic-blue civic-focus rounded"
                          >
                            {c.title}
                          </Link>
                          <p className="caption-5 mt-0.5 flex items-center gap-1 text-slate-500">
                            <MapPin className="h-3.5 w-3.5 shrink-0" weight="bold" />
                            <span>{c.address}</span>
                          </p>
                        </td>
                        <td className="px-4 py-3 caption-4 text-slate-600">
                          <span className="block text-slate-800">{c.category_name}</span>
                          <span className="caption-5 text-slate-500">
                            {c.department_name}
                          </span>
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
                        <td className="px-4 py-3 caption-4 text-slate-600">
                          {formatRelativeDeadline(c.sla_deadline, c.status)}
                        </td>
                        <td className="px-4 py-3 caption-5 text-slate-500">
                          {formatDateTime(c.created_at)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            to={`/complaints/${c.id}`}
                            className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1 button-xsm transition duration-hover ease-civic civic-focus ${
                              needsConfirm
                                ? "border-teal-600 bg-teal-600 text-white hover:bg-teal-700"
                                : "border-slate-200 bg-white text-civic-navy hover:bg-slate-100"
                            }`}
                          >
                            <span>{needsConfirm ? "Confirm" : "View"}</span>
                            <ArrowRight className="h-3.5 w-3.5" weight="bold" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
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

          {/* Mobile & Tablet Card Layout */}
          <div className="space-y-3 lg:hidden">
            {data.results.map((c) => {
              const needsConfirm = c.status === "RESOLVED_PENDING_CONFIRMATION";
              return (
                <Link
                  key={c.id}
                  to={`/complaints/${c.id}`}
                  className={`block rounded-2xl border p-4 shadow-card transition duration-hover ease-civic civic-focus ${
                    needsConfirm
                      ? "border-teal-300 bg-teal-50/70 hover:border-teal-500"
                      : "border-slate-200 bg-white hover:border-civic-blue"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono caption-3 text-civic-navy">
                      {c.reference_id}
                    </span>
                    <PriorityBadge
                      level={c.effective_priority_level}
                      score={c.priority_score}
                      overridden={c.is_priority_overridden}
                    />
                  </div>

                  <h3 className="title-3 mt-2 text-slate-900">{c.title}</h3>
                  <p className="caption-5 mt-1 flex items-center gap-1 text-slate-600">
                    <MapPin className="h-3.5 w-3.5 shrink-0" weight="bold" />
                    <span>{c.address}</span>
                  </p>
                  <p className="caption-5 mt-1 text-slate-500">
                    {c.category_name} ({c.department_name})
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={c.status} />
                      <OverdueBadge isOverdue={c.is_overdue} />
                    </div>
                    <span className="caption-5 font-mono text-slate-600">
                      {formatRelativeDeadline(c.sla_deadline, c.status)}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 caption-5 text-slate-500">
                    <span>{formatDateTime(c.created_at)}</span>
                    <span
                      className={`inline-flex items-center gap-1 button-xsm ${
                        needsConfirm ? "text-teal-800" : "text-civic-blue"
                      }`}
                    >
                      <span>{needsConfirm ? "Confirm resolution" : "Open details"}</span>
                      <ArrowRight className="h-3.5 w-3.5" weight="bold" />
                    </span>
                  </div>
                </Link>
              );
            })}

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
              <Pagination
                page={data.current_page}
                totalPages={data.total_pages}
                totalCount={data.count}
                onPageChange={setPage}
              />
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
