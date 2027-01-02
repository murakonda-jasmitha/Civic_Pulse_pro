import React, { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Clock,
  Funnel,
  MagnifyingGlass,
  MapPin,
  SlidersHorizontal,
  UserCheck,
} from "@phosphor-icons/react";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { Pagination } from "../components/Pagination";
import { OverdueBadge, PriorityBadge, StatusBadge } from "../components/StatusBadge";
import { Button, Card, TableSkeleton } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getApiErrorMessage } from "../services/api";
import { complaintsApi, metaApi } from "../services/civicService";
import { formatRelativeDeadline, STATUS_META } from "../utils/formatters";

function getAvailableNextStatuses(currentStatus) {
  if (currentStatus === "REPORTED") {
    return ["UNDER_REVIEW", "ASSIGNED", "IN_PROGRESS"];
  }
  if (currentStatus === "UNDER_REVIEW") {
    return ["ASSIGNED", "IN_PROGRESS", "RESOLVED_PENDING_CONFIRMATION"];
  }
  if (currentStatus === "ASSIGNED") {
    return ["IN_PROGRESS", "RESOLVED_PENDING_CONFIRMATION"];
  }
  if (currentStatus === "IN_PROGRESS") {
    return ["RESOLVED_PENDING_CONFIRMATION"];
  }
  if (currentStatus === "REOPENED") {
    return [
      "UNDER_REVIEW",
      "ASSIGNED",
      "IN_PROGRESS",
      "RESOLVED_PENDING_CONFIRMATION",
    ];
  }
  return [];
}

export function AuthorityComplaintsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [authorities, setAuthorities] = useState([]);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(() => ({
    search: "",
    status: searchParams.get("status") || "",
    category: "",
    effective_priority: "",
    is_overdue: searchParams.get("is_overdue") === "true" ? "true" : "",
    assigned_to_me: searchParams.get("assigned_to_me") === "true",
  }));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Quick Assign Modal
  const [assignModalComplaint, setAssignModalComplaint] = useState(null);
  const [assignAuthId, setAssignAuthId] = useState("");
  const [assignNote, setAssignNote] = useState("");
  const [submittingAssign, setSubmittingAssign] = useState(false);

  // Quick Status Modal
  const [statusModalComplaint, setStatusModalComplaint] = useState(null);
  const [nextStatus, setNextStatus] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [resolutionDesc, setResolutionDesc] = useState("");
  const [resolutionImg, setResolutionImg] = useState(null);
  const [submittingStatus, setSubmittingStatus] = useState(false);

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
      if (filters.effective_priority) {
        params.effective_priority = filters.effective_priority;
      }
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

  const updateFilter = (key, value) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const resetFilters = () => {
    setPage(1);
    setFilters({
      search: "",
      status: "",
      category: "",
      effective_priority: "",
      is_overdue: "",
      assigned_to_me: false,
    });
  };

  const openAssignModal = async (complaint) => {
    setAssignModalComplaint(complaint);
    setAssignNote("");
    try {
      const params =
        user?.role === "AUTHORITY" && complaint.department
          ? { department: complaint.department }
          : complaint.department && user?.role === "ADMIN"
          ? { department: complaint.department }
          : {};
      const list = await metaApi.getAuthorities(params);
      setAuthorities(list);
      if (complaint.assigned_authority) {
        setAssignAuthId(String(complaint.assigned_authority));
      } else if (list.length > 0) {
        setAssignAuthId(String(list[0].id));
      } else {
        setAssignAuthId("");
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load department officers."));
    }
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assignModalComplaint || !assignAuthId) return;
    setSubmittingAssign(true);
    try {
      await complaintsApi.assign(assignModalComplaint.id, {
        authority_id: Number(assignAuthId),
        note: assignNote.trim(),
      });
      toast.success(
        `Assigned ${assignModalComplaint.reference_id} successfully.`,
        "Officer assigned"
      );
      setAssignModalComplaint(null);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to assign complaint."));
    } finally {
      setSubmittingAssign(false);
    }
  };

  const openStatusModal = (complaint) => {
    const options = getAvailableNextStatuses(complaint.status);
    setStatusModalComplaint(complaint);
    setNextStatus(options[0] || "");
    setStatusNote("");
    setResolutionDesc("");
    setResolutionImg(null);
  };

  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    if (!statusModalComplaint || !nextStatus) return;

    if (
      nextStatus === "RESOLVED_PENDING_CONFIRMATION" &&
      resolutionDesc.trim().length < 10
    ) {
      toast.error(
        "Enter at least 10 characters describing the resolution work.",
        "Resolution details required"
      );
      return;
    }

    setSubmittingStatus(true);
    try {
      const fd = new FormData();
      fd.append("status", nextStatus);
      fd.append("note", statusNote.trim());
      if (nextStatus === "RESOLVED_PENDING_CONFIRMATION") {
        fd.append("resolution_description", resolutionDesc.trim());
        if (resolutionImg) {
          fd.append("resolution_image", resolutionImg);
        }
      }
      await complaintsApi.updateStatus(statusModalComplaint.id, fd);
      toast.success(
        `${statusModalComplaint.reference_id} moved to ${(STATUS_META[nextStatus] || {}).label || nextStatus}.`,
        "Status updated"
      );
      setStatusModalComplaint(null);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update complaint status."));
    } finally {
      setSubmittingStatus(false);
    }
  };

  const hasActiveFilters = Boolean(
    filters.search ||
      filters.status ||
      filters.category ||
      filters.effective_priority ||
      filters.is_overdue ||
      filters.assigned_to_me
  );

  return (
    <AppLayout
      title={
        user?.role === "ADMIN"
          ? "City Wide Complaint Registry"
          : "Department Complaint Queue"
      }
      subtitle="Sorted by explainable impact priority score; assign officers, transition workflow stages, or inspect full details"
    >
      {/* Filter Bar */}
      <Card padding="md" className="mb-6 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <MagnifyingGlass
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              weight="bold"
            />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => updateFilter("search", e.target.value)}
              placeholder="Search reference, title, ward, address..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 body-6 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={filters.category}
            onChange={(e) => updateFilter("category", e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={filters.effective_priority}
            onChange={(e) => updateFilter("effective_priority", e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
          >
            <option value="">All priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <select
            aria-label="Filter by status"
            value={filters.status}
            onChange={(e) => updateFilter("status", e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900 focus:border-civic-blue focus:outline-none focus:ring-2 focus:ring-blue-100"
          >
            <option value="">All statuses</option>
            <option value="REPORTED">Reported</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED_PENDING_CONFIRMATION">
              Awaiting Citizen Confirmation
            </option>
            <option value="REOPENED">Reopened</option>
            <option value="CLOSED">Closed</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                updateFilter(
                  "is_overdue",
                  filters.is_overdue === "true" ? "" : "true"
                )
              }
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1 button-xsm transition duration-hover ease-civic civic-focus ${
                filters.is_overdue === "true"
                  ? "border-red-600 bg-red-600 text-white"
                  : "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
              }`}
            >
              <Clock className="h-3.5 w-3.5" weight="bold" />
              <span>SLA overdue only</span>
            </button>

            <button
              type="button"
              onClick={() =>
                updateFilter("assigned_to_me", !filters.assigned_to_me)
              }
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1 button-xsm transition duration-hover ease-civic civic-focus ${
                filters.assigned_to_me
                  ? "border-civic-navy bg-civic-navy text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" weight="bold" />
              <span>Assigned to me</span>
            </button>
          </div>

          {hasActiveFilters && (
            <Button type="button" variant="ghost" size="xs" onClick={resetFilters}>
              Reset filters
            </Button>
          )}
        </div>
      </Card>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={6} columns={7} />
      ) : !data?.results?.length ? (
        <EmptyState
          title="No matching complaints"
          description="Try adjusting your search or filter selections to inspect department records."
          action={
            hasActiveFilters && (
              <Button type="button" variant="secondary" size="sm" onClick={resetFilters}>
                Clear filters
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card xl:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-civic-subtle caption-3 uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Citizen issue and location</th>
                    <th className="px-4 py-3">Category and dept</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Status and SLA</th>
                    <th className="px-4 py-3">Officer</th>
                    <th className="px-4 py-3 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.results.map((c) => {
                    const nextOptions = getAvailableNextStatuses(c.status);
                    return (
                      <tr
                        key={c.id}
                        className="transition duration-hover ease-civic hover:bg-slate-50"
                      >
                        <td className="px-4 py-3 align-top font-mono caption-3 text-civic-navy">
                          <Link
                            to={`/complaints/${c.id}`}
                            className="hover:underline civic-focus rounded"
                          >
                            {c.reference_id}
                          </Link>
                        </td>
                        <td className="max-w-xs px-4 py-3 align-top">
                          <Link
                            to={`/complaints/${c.id}`}
                            className="body-4 text-slate-900 hover:text-civic-blue civic-focus rounded"
                          >
                            {c.title}
                          </Link>
                          <p className="caption-5 mt-1 line-clamp-2 text-slate-600">
                            {c.description}
                          </p>
                          <p className="caption-5 mt-1 flex items-center gap-1 text-slate-500">
                            <MapPin className="h-3.5 w-3.5 shrink-0" weight="bold" />
                            <span>
                              {c.address}
                              {c.ward ? ` (${c.ward})` : ""}
                            </span>
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top caption-4">
                          <span className="block text-slate-800">{c.category_name}</span>
                          <span className="caption-5 text-slate-500">
                            {c.department_name}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <PriorityBadge
                            level={c.effective_priority_level}
                            score={c.priority_score}
                            overridden={c.is_priority_overridden}
                          />
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="flex flex-col items-start gap-1">
                            <StatusBadge status={c.status} />
                            <OverdueBadge isOverdue={c.is_overdue} />
                            <span className="caption-5 font-mono text-slate-500">
                              {formatRelativeDeadline(c.sla_deadline, c.status)}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top caption-4 text-slate-700">
                          {c.assigned_authority_name || "Unassigned"}
                        </td>
                        <td className="px-4 py-3 align-top text-right">
                          <div className="inline-flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openAssignModal(c)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 button-xsm text-slate-700 transition duration-hover ease-civic hover:bg-slate-100 civic-focus"
                            >
                              <UserCheck className="h-3.5 w-3.5" weight="bold" />
                              <span>Assign</span>
                            </button>
                            {nextOptions.length > 0 && (
                              <button
                                type="button"
                                onClick={() => openStatusModal(c)}
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-civic-sky px-2 py-1 button-xsm text-civic-blue transition duration-hover ease-civic hover:bg-blue-100 civic-focus"
                              >
                                <SlidersHorizontal
                                  className="h-3.5 w-3.5"
                                  weight="bold"
                                />
                                <span>Status</span>
                              </button>
                            )}
                            <Link
                              to={`/complaints/${c.id}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-civic-navy bg-civic-navy px-2 py-1 button-xsm text-white transition duration-hover ease-civic hover:bg-civic-ink civic-focus"
                            >
                              <span>Manage</span>
                              <ArrowRight className="h-3.5 w-3.5" weight="bold" />
                            </Link>
                          </div>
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

          {/* Mobile & Tablet Cards */}
          <div className="space-y-3 xl:hidden">
            {data.results.map((c) => {
              const nextOptions = getAvailableNextStatuses(c.status);
              return (
                <Card key={c.id} padding="md" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      to={`/complaints/${c.id}`}
                      className="font-mono caption-3 text-civic-navy hover:underline"
                    >
                      {c.reference_id}
                    </Link>
                    <PriorityBadge
                      level={c.effective_priority_level}
                      score={c.priority_score}
                      overridden={c.is_priority_overridden}
                    />
                  </div>

                  <div>
                    <Link
                      to={`/complaints/${c.id}`}
                      className="title-3 text-slate-900 hover:text-civic-blue"
                    >
                      {c.title}
                    </Link>
                    <p className="caption-2 mt-1 line-clamp-2 text-slate-600">
                      {c.description}
                    </p>
                  </div>

                  <div className="space-y-1 caption-5 text-slate-500">
                    <p className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 shrink-0" weight="bold" />
                      <span>
                        {c.address}
                        {c.ward ? ` (${c.ward})` : ""}
                      </span>
                    </p>
                    <p>
                      {c.category_name} | {c.department_name} | Officer:{" "}
                      {c.assigned_authority_name || "Unassigned"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={c.status} />
                      <OverdueBadge isOverdue={c.is_overdue} />
                    </div>
                    <span className="caption-5 font-mono text-slate-600">
                      {formatRelativeDeadline(c.sla_deadline, c.status)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      icon={UserCheck}
                      onClick={() => openAssignModal(c)}
                    >
                      Assign
                    </Button>
                    {nextOptions.length > 0 && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        icon={SlidersHorizontal}
                        onClick={() => openStatusModal(c)}
                      >
                        Update status
                      </Button>
                    )}
                    <Link to={`/complaints/${c.id}`}>
                      <Button variant="primary" size="xs" iconRight={ArrowRight}>
                        Details
                      </Button>
                    </Link>
                  </div>
                </Card>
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

      {/* Assign Officer Modal */}
      <Modal
        open={Boolean(assignModalComplaint)}
        title={
          assignModalComplaint
            ? `Assign ${assignModalComplaint.reference_id}`
            : "Assign officer"
        }
        onClose={() => setAssignModalComplaint(null)}
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <p className="body-6 text-slate-600">
            Select a municipal authority officer in{" "}
            <strong className="text-slate-900">
              {assignModalComplaint?.department_name || "the department"}
            </strong>{" "}
            to take accountability for this complaint.
          </p>

          <div>
            <label
              htmlFor="assign-officer-select"
              className="caption-3 block uppercase text-slate-600"
            >
              Municipal officer
            </label>
            <select
              id="assign-officer-select"
              required
              value={assignAuthId}
              onChange={(e) => setAssignAuthId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
            >
              {authorities.length === 0 ? (
                <option value="">No active officers available</option>
              ) : (
                authorities.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name} ({a.department_name || "No department"})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="assign-note"
              className="caption-3 block uppercase text-slate-600"
            >
              Assignment note (optional)
            </label>
            <input
              id="assign-note"
              type="text"
              value={assignNote}
              onChange={(e) => setAssignNote(e.target.value)}
              placeholder="Dispatch instructions or inspection context"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setAssignModalComplaint(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={!assignAuthId}
              loading={submittingAssign}
            >
              Confirm assignment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Update Workflow Status Modal */}
      <Modal
        open={Boolean(statusModalComplaint)}
        title={
          statusModalComplaint
            ? `Update status: ${statusModalComplaint.reference_id}`
            : "Update status"
        }
        onClose={() => setStatusModalComplaint(null)}
      >
        <form onSubmit={handleStatusSubmit} className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-civic-subtle p-3 caption-2">
            <span className="text-slate-600">Current stage: </span>
            <StatusBadge status={statusModalComplaint?.status} />
            <p className="caption-5 mt-2 text-slate-500">
              Authorities cannot close tickets directly. Marking resolved moves the
              issue to Awaiting Citizen Confirmation.
            </p>
          </div>

          <div>
            <label
              htmlFor="next-status-select"
              className="caption-3 block uppercase text-slate-600"
            >
              Next workflow stage
            </label>
            <select
              id="next-status-select"
              required
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
            >
              {getAvailableNextStatuses(statusModalComplaint?.status).map((s) => (
                <option key={s} value={s}>
                  {(STATUS_META[s] || {}).label || s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="status-note"
              className="caption-3 block uppercase text-slate-600"
            >
              Progress note
            </label>
            <input
              id="status-note"
              type="text"
              value={statusNote}
              onChange={(e) => setStatusNote(e.target.value)}
              placeholder="Field crew dispatched or site update"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
            />
          </div>

          {nextStatus === "RESOLVED_PENDING_CONFIRMATION" && (
            <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
              <div>
                <label
                  htmlFor="res-desc"
                  className="caption-3 block uppercase text-emerald-900"
                >
                  Resolution description (minimum 10 characters)
                </label>
                <textarea
                  id="res-desc"
                  rows={3}
                  required
                  minLength={10}
                  value={resolutionDesc}
                  onChange={(e) => setResolutionDesc(e.target.value)}
                  placeholder="Describe the completed municipal repair..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 body-6 text-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="res-img"
                  className="caption-3 block uppercase text-emerald-900"
                >
                  Resolution evidence photo (optional)
                </label>
                <input
                  id="res-img"
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  onChange={(e) => setResolutionImg(e.target.files?.[0] || null)}
                  className="mt-1 block w-full caption-4 text-slate-700"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setStatusModalComplaint(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="accent"
              size="sm"
              disabled={!nextStatus}
              loading={submittingStatus}
            >
              Apply transition
            </Button>
          </div>
        </form>
      </Modal>
    </AppLayout>
  );
}
