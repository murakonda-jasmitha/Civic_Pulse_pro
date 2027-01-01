import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Clock,
  MagnifyingGlass,
  MapPin,
  ShieldWarning,
  SlidersHorizontal,
  UserCheck,
} from "@phosphor-icons/react";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { Pagination } from "../components/Pagination";
import { OverdueBadge, PriorityBadge, StatusBadge } from "../components/StatusBadge";
import { Button, Card, TableSkeleton } from "../components/ui";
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

export function AdminComplaintsPage() {
  const toast = useToast();

  const [data, setData] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [authorities, setAuthorities] = useState([]);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    search: "",
    department: "",
    category: "",
    effective_priority: "",
    status: "",
    is_overdue: "",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Modals
  const [assignModal, setAssignModal] = useState(null);
  const [assignAuthId, setAssignAuthId] = useState("");
  const [assignNote, setAssignNote] = useState("");
  const [savingAssign, setSavingAssign] = useState(false);

  const [statusModal, setStatusModal] = useState(null);
  const [nextStatus, setNextStatus] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [resolutionDesc, setResolutionDesc] = useState("");
  const [resolutionImg, setResolutionImg] = useState(null);
  const [savingStatus, setSavingStatus] = useState(false);

  const [overrideModal, setOverrideModal] = useState(null);
  const [overrideLevel, setOverrideLevel] = useState("CRITICAL");
  const [overrideReason, setOverrideReason] = useState("");
  const [savingOverride, setSavingOverride] = useState(false);

  useEffect(() => {
    Promise.all([
      metaApi.getDepartments().catch(() => []),
      metaApi.getCategories().catch(() => []),
    ]).then(([depts, cats]) => {
      setDepartments(depts);
      setCategories(cats);
    });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { page, ordering: "-priority_score,-created_at" };
      if (filters.search.trim()) params.search = filters.search.trim();
      if (filters.department) params.department = filters.department;
      if (filters.category) params.category = filters.category;
      if (filters.effective_priority) {
        params.effective_priority = filters.effective_priority;
      }
      if (filters.status) params.status = filters.status;
      if (filters.is_overdue) params.is_overdue = filters.is_overdue;

      const res = await complaintsApi.list(params);
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load city complaint registry."));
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
      department: "",
      category: "",
      effective_priority: "",
      status: "",
      is_overdue: "",
    });
  };

  const openAssign = async (complaint) => {
    setAssignModal(complaint);
    setAssignNote("");
    try {
      const list = await metaApi.getAuthorities(
        complaint.department ? { department: complaint.department } : {}
      );
      setAuthorities(list);
      if (complaint.assigned_authority) {
        setAssignAuthId(String(complaint.assigned_authority));
      } else if (list.length > 0) {
        setAssignAuthId(String(list[0].id));
      } else {
        setAssignAuthId("");
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load officers."));
    }
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assignModal || !assignAuthId) return;
    setSavingAssign(true);
    try {
      await complaintsApi.assign(assignModal.id, {
        authority_id: Number(assignAuthId),
        note: assignNote.trim(),
      });
      toast.success(`Assigned ${assignModal.reference_id}.`, "Officer assigned");
      setAssignModal(null);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingAssign(false);
    }
  };

  const openStatus = (complaint) => {
    const opts = getAvailableNextStatuses(complaint.status);
    setStatusModal(complaint);
    setNextStatus(opts[0] || "");
    setStatusNote("");
    setResolutionDesc("");
    setResolutionImg(null);
  };

  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    if (!statusModal || !nextStatus) return;
    if (
      nextStatus === "RESOLVED_PENDING_CONFIRMATION" &&
      resolutionDesc.trim().length < 10
    ) {
      toast.error("Provide at least 10 characters for resolution details.");
      return;
    }
    setSavingStatus(true);
    try {
      const fd = new FormData();
      fd.append("status", nextStatus);
      fd.append("note", statusNote.trim());
      if (nextStatus === "RESOLVED_PENDING_CONFIRMATION") {
        fd.append("resolution_description", resolutionDesc.trim());
        if (resolutionImg) fd.append("resolution_image", resolutionImg);
      }
      await complaintsApi.updateStatus(statusModal.id, fd);
      toast.success(
        `${statusModal.reference_id} updated to ${(STATUS_META[nextStatus] || {}).label || nextStatus}.`,
        "Status updated"
      );
      setStatusModal(null);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingStatus(false);
    }
  };

  const openOverride = (complaint) => {
    setOverrideModal(complaint);
    setOverrideLevel(complaint.effective_priority_level || "CRITICAL");
    setOverrideReason("");
  };

  const handleOverrideSubmit = async (e) => {
    e.preventDefault();
    if (!overrideModal) return;
    if (overrideReason.trim().length < 10) {
      toast.error("Justification must be at least 10 characters.");
      return;
    }
    setSavingOverride(true);
    try {
      await complaintsApi.overridePriority(overrideModal.id, {
        priority_level: overrideLevel,
        reason: overrideReason.trim(),
      });
      toast.success(
        `Priority overridden to ${overrideLevel} for ${overrideModal.reference_id}.`,
        "Priority override saved"
      );
      setOverrideModal(null);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingOverride(false);
    }
  };

  const hasFilters = Boolean(
    filters.search ||
      filters.department ||
      filters.category ||
      filters.effective_priority ||
      filters.status ||
      filters.is_overdue
  );

  return (
    <AppLayout
      title="City Wide Complaint Registry"
      subtitle="Search, filter across departments, assign officers, and apply administrator priority overrides"
    >
      {/* Advanced Filter Bar */}
      <Card padding="md" className="mb-6 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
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
            aria-label="Filter by department"
            value={filters.department}
            onChange={(e) => updateFilter("department", e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
          >
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={filters.category}
            onChange={(e) => updateFilter("category", e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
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
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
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
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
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

        <div className="flex flex-wrap items-center justify-between gap-3">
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

          {hasFilters && (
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
          description="Clear filters to inspect all city wide complaint records."
          action={
            hasFilters && (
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
                    <th className="px-4 py-3">Issue and location</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Status and SLA</th>
                    <th className="px-4 py-3">Officer</th>
                    <th className="px-4 py-3 text-right">Admin controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.results.map((c) => {
                    const nextOptions = getAvailableNextStatuses(c.status);
                    return (
                      <tr key={c.id} className="hover:bg-slate-50">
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
                          <p className="caption-5 mt-1 flex items-center gap-1 text-slate-500">
                            <MapPin className="h-3.5 w-3.5 shrink-0" weight="bold" />
                            <span>
                              {c.address}
                              {c.ward ? ` (${c.ward})` : ""}
                            </span>
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top caption-4 text-slate-700">
                          <span className="block">{c.department_name}</span>
                          <span className="caption-5 text-slate-500">
                            {c.category_name}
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
                        <td className="px-4 py-3 align-top caption-4 text-slate-600">
                          {c.assigned_authority_name || "Unassigned"}
                        </td>
                        <td className="px-4 py-3 align-top text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openAssign(c)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 button-xsm text-slate-700 hover:bg-slate-100 civic-focus"
                            >
                              <UserCheck className="h-3.5 w-3.5" weight="bold" />
                              <span>Assign</span>
                            </button>
                            {nextOptions.length > 0 && (
                              <button
                                type="button"
                                onClick={() => openStatus(c)}
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-civic-sky px-2 py-1 button-xsm text-civic-blue hover:bg-blue-100 civic-focus"
                              >
                                <SlidersHorizontal
                                  className="h-3.5 w-3.5"
                                  weight="bold"
                                />
                                <span>Status</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openOverride(c)}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 button-xsm text-amber-800 hover:bg-amber-100 civic-focus"
                            >
                              <ShieldWarning className="h-3.5 w-3.5" weight="bold" />
                              <span>Override</span>
                            </button>
                            <Link
                              to={`/complaints/${c.id}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-civic-navy bg-civic-navy px-2 py-1 button-xsm text-white hover:bg-civic-ink civic-focus"
                            >
                              <span>Open</span>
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
                  <Link
                    to={`/complaints/${c.id}`}
                    className="title-3 block text-slate-900 hover:text-civic-blue"
                  >
                    {c.title}
                  </Link>
                  <p className="caption-5 text-slate-600">
                    {c.department_name} | {c.category_name} | {c.address}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={c.status} />
                      <OverdueBadge isOverdue={c.is_overdue} />
                    </div>
                    <span className="caption-5 font-mono text-slate-600">
                      {formatRelativeDeadline(c.sla_deadline, c.status)}
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      icon={UserCheck}
                      onClick={() => openAssign(c)}
                    >
                      Assign
                    </Button>
                    {nextOptions.length > 0 && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        icon={SlidersHorizontal}
                        onClick={() => openStatus(c)}
                      >
                        Status
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      icon={ShieldWarning}
                      onClick={() => openOverride(c)}
                    >
                      Override
                    </Button>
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

      {/* Assign Modal */}
      <Modal
        open={Boolean(assignModal)}
        title={assignModal ? `Assign ${assignModal.reference_id}` : "Assign officer"}
        onClose={() => setAssignModal(null)}
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <div>
            <label className="caption-3 block uppercase text-slate-600">
              Target municipal officer
            </label>
            <select
              required
              value={assignAuthId}
              onChange={(e) => setAssignAuthId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
            >
              {authorities.length === 0 ? (
                <option value="">No active officers found</option>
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
            <label className="caption-3 block uppercase text-slate-600">
              Note (optional)
            </label>
            <input
              type="text"
              value={assignNote}
              onChange={(e) => setAssignNote(e.target.value)}
              placeholder="Assignment instructions"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setAssignModal(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={!assignAuthId}
              loading={savingAssign}
            >
              Save assignment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Status Modal */}
      <Modal
        open={Boolean(statusModal)}
        title={statusModal ? `Update status: ${statusModal.reference_id}` : "Update status"}
        onClose={() => setStatusModal(null)}
      >
        <form onSubmit={handleStatusSubmit} className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-civic-subtle p-3 caption-4 text-slate-600">
            Tickets cannot be closed directly by staff; marking resolved sends the
            complaint for citizen confirmation.
          </div>
          <div>
            <label className="caption-3 block uppercase text-slate-600">
              Next status
            </label>
            <select
              required
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
            >
              {getAvailableNextStatuses(statusModal?.status).map((s) => (
                <option key={s} value={s}>
                  {(STATUS_META[s] || {}).label || s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="caption-3 block uppercase text-slate-600">
              Progress note
            </label>
            <input
              type="text"
              value={statusNote}
              onChange={(e) => setStatusNote(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
            />
          </div>
          {nextStatus === "RESOLVED_PENDING_CONFIRMATION" && (
            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
              <textarea
                rows={3}
                required
                minLength={10}
                value={resolutionDesc}
                onChange={(e) => setResolutionDesc(e.target.value)}
                placeholder="Resolution description (minimum 10 characters)"
                className="w-full rounded-lg border border-slate-300 bg-white p-2 body-6 text-slate-900"
              />
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp"
                onChange={(e) => setResolutionImg(e.target.files?.[0] || null)}
                className="caption-4 text-slate-700"
              />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setStatusModal(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="accent"
              size="sm"
              loading={savingStatus}
            >
              Apply transition
            </Button>
          </div>
        </form>
      </Modal>

      {/* Priority Override Modal */}
      <Modal
        open={Boolean(overrideModal)}
        title={
          overrideModal
            ? `Priority override: ${overrideModal.reference_id}`
            : "Override priority"
        }
        onClose={() => setOverrideModal(null)}
      >
        <form onSubmit={handleOverrideSubmit} className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 caption-4 text-amber-900">
            Priority overrides recalculate the SLA deadline and create an immutable
            AdminAuditLog entry.
          </div>
          <div>
            <label className="caption-3 block uppercase text-slate-600">
              Override priority level
            </label>
            <select
              value={overrideLevel}
              onChange={(e) => setOverrideLevel(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6 text-slate-900"
            >
              <option value="CRITICAL">CRITICAL</option>
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="LOW">LOW</option>
            </select>
          </div>
          <div>
            <label className="caption-3 block uppercase text-slate-600">
              Override justification (minimum 10 characters)
            </label>
            <textarea
              rows={3}
              required
              minLength={10}
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Explain why administrative priority override is required..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 body-6 text-slate-900"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setOverrideModal(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={savingOverride}
            >
              Apply override
            </Button>
          </div>
        </form>
      </Modal>
    </AppLayout>
  );
}
