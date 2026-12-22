import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
  Users,
} from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { CivicMap } from "../components/CivicMap";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { PriorityBreakdownCard } from "../components/PriorityBreakdownCard";
import { OverdueBadge, PriorityBadge, StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../services/api";
import { complaintsApi, metaApi } from "../services/civicService";
import {
  formatDateTime,
  formatRelativeDeadline,
  resolveMediaUrl,
} from "../utils/formatters";

export function ComplaintDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [complaint, setComplaint] = useState(null);
  const [authorities, setAuthorities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionMsg, setActionMsg] = useState("");

  // Action states
  const [verifyType, setVerifyType] = useState("CONFIRMED");
  const [verifyComment, setVerifyComment] = useState("");
  const [verifyFile, setVerifyFile] = useState(null);

  const [confirmFeedback, setConfirmFeedback] = useState("");
  const [reopenReason, setReopenReason] = useState("");

  const [assignAuthId, setAssignAuthId] = useState("");
  const [nextStatus, setNextStatus] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [resolutionDesc, setResolutionDesc] = useState("");
  const [resolutionImg, setResolutionImg] = useState(null);
  const [authorityReply, setAuthorityReply] = useState("");

  const [overrideLevel, setOverrideLevel] = useState("CRITICAL");
  const [overrideReason, setOverrideReason] = useState("");

  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await complaintsApi.get(id);
      setComplaint(data);
      if (user?.role === "AUTHORITY" || user?.role === "ADMIN") {
        const authList = await metaApi.getAuthorities(
          user.role === "AUTHORITY" && data.department
            ? { department: data.department }
            : {}
        );
        setAuthorities(authList);
        if (data.assigned_authority) {
          setAssignAuthId(String(data.assigned_authority));
        } else if (authList.length) {
          setAssignAuthId(String(authList[0].id));
        }
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load complaint details."));
    } finally {
      setLoading(false);
    }
  }, [id, user?.role]);

  useEffect(() => {
    load();
  }, [load]);

  const runAction = async (fn, successText) => {
    setBusy(true);
    setError("");
    setActionMsg("");
    try {
      await fn();
      setActionMsg(successText);
      await load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append("verification_type", verifyType);
    fd.append("comment", verifyComment);
    if (verifyFile) fd.append("evidence_image", verifyFile);
    runAction(() => complaintsApi.verify(id, fd), "Community verification recorded.");
  };

  const handleConfirmResolution = () => {
    runAction(
      () => complaintsApi.confirmResolution(id, { feedback: confirmFeedback }),
      "Resolution confirmed. Complaint is now closed."
    );
  };

  const handleReopen = (e) => {
    e.preventDefault();
    runAction(
      () => complaintsApi.reopen(id, { reason: reopenReason }),
      "Complaint disputed and reopened for municipal action."
    );
  };

  const handleAssign = (e) => {
    e.preventDefault();
    runAction(
      () => complaintsApi.assign(id, { authority_id: Number(assignAuthId) }),
      "Complaint assigned successfully."
    );
  };

  const handleStatusUpdate = (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append("status", nextStatus);
    fd.append("note", statusNote);
    if (nextStatus === "RESOLVED_PENDING_CONFIRMATION") {
      fd.append("resolution_description", resolutionDesc);
      if (resolutionImg) fd.append("resolution_image", resolutionImg);
    }
    runAction(
      () => complaintsApi.updateStatus(id, fd),
      `Complaint status updated to ${nextStatus}.`
    );
  };

  const handleAuthorityRespond = (e) => {
    e.preventDefault();
    runAction(
      () => complaintsApi.respond(id, { response: authorityReply }),
      "Response sent to citizen."
    );
  };

  const handleOverridePriority = (e) => {
    e.preventDefault();
    runAction(
      () =>
        complaintsApi.overridePriority(id, {
          priority_level: overrideLevel,
          reason: overrideReason,
        }),
      "Administrator priority override applied."
    );
  };

  const isOwner = user?.id === complaint?.citizen;
  const isCitizen = user?.role === "CITIZEN";
  const isAuthorityOrAdmin = user?.role === "AUTHORITY" || user?.role === "ADMIN";
  const isAdmin = user?.role === "ADMIN";

  const availableNextStatuses = () => {
    const cur = complaint?.status;
    if (cur === "REPORTED") return ["UNDER_REVIEW", "ASSIGNED", "IN_PROGRESS"];
    if (cur === "UNDER_REVIEW")
      return ["ASSIGNED", "IN_PROGRESS", "RESOLVED_PENDING_CONFIRMATION"];
    if (cur === "ASSIGNED") return ["IN_PROGRESS", "RESOLVED_PENDING_CONFIRMATION"];
    if (cur === "IN_PROGRESS") return ["RESOLVED_PENDING_CONFIRMATION"];
    if (cur === "REOPENED")
      return ["UNDER_REVIEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED_PENDING_CONFIRMATION"];
    return [];
  };

  return (
    <AppLayout
      title={complaint ? `${complaint.reference_id} — ${complaint.title}` : "Complaint Details"}
      subtitle={complaint ? `${complaint.category_name} · ${complaint.department_name}` : ""}
    >
      <ErrorBanner message={error} onRetry={load} />
      {actionMsg && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {actionMsg}
        </div>
      )}

      {loading || !complaint ? (
        <LoadingSpinner />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Main Column */}
          <div className="space-y-6 lg:col-span-8">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={complaint.status} />
                <PriorityBadge
                  level={complaint.effective_priority_level}
                  score={complaint.priority_score}
                  overridden={complaint.is_priority_overridden}
                />
                <OverdueBadge isOverdue={complaint.is_overdue} />
                {complaint.duplicate_of && (
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                    Linked duplicate of {complaint.duplicate_of_reference}
                  </span>
                )}
              </div>

              <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {complaint.description}
              </p>

              <div className="mt-5 grid gap-3 rounded-lg bg-slate-50 p-4 text-xs sm:grid-cols-2">
                <div>
                  <span className="font-semibold text-slate-500">Location:</span>{" "}
                  <span className="text-slate-900">{complaint.address}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Ward:</span>{" "}
                  <span className="text-slate-900">{complaint.ward || "—"}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Reported By:</span>{" "}
                  <span className="text-slate-900">{complaint.citizen_name}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Assigned Officer:</span>{" "}
                  <span className="text-slate-900">
                    {complaint.assigned_authority_name || "Pending assignment"}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">SLA Deadline:</span>{" "}
                  <span className="text-slate-900">
                    {formatDateTime(complaint.sla_deadline)} (
                    {formatRelativeDeadline(complaint.sla_deadline, complaint.status)})
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Linked Reports:</span>{" "}
                  <span className="text-slate-900">
                    {complaint.linked_reports_count} duplicate(s) ·{" "}
                    {complaint.verifications_count} verification(s)
                  </span>
                </div>
              </div>

              {complaint.ai_summary && (
                <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50/50 p-3 text-xs text-slate-700">
                  <strong className="text-civic-navy">
                    Triage Summary ({complaint.ai_analysis_source}):
                  </strong>{" "}
                  {complaint.ai_summary}
                </div>
              )}
            </div>

            {/* Evidence Gallery */}
            {complaint.images?.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-sm font-semibold text-slate-900">
                  Photographic Evidence ({complaint.images.length})
                </h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  {complaint.images.map((img) => (
                    <div
                      key={img.id}
                      className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                    >
                      <img
                        src={resolveMediaUrl(img.image)}
                        alt={img.caption || img.image_type}
                        className="h-40 w-full object-cover"
                      />
                      <div className="p-2 text-[11px] text-slate-600">
                        <span className="font-semibold">{img.image_type}</span>
                        {img.caption ? ` · ${img.caption}` : ""}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Resolution Section */}
            {(complaint.resolution_description || complaint.resolution_image) && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-6 shadow-sm">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Authority Resolution Evidence
                </h3>
                <p className="mt-2 text-sm text-slate-700">
                  {complaint.resolution_description}
                </p>
                {complaint.resolution_image && (
                  <img
                    src={resolveMediaUrl(complaint.resolution_image)}
                    alt="Resolution evidence"
                    className="mt-3 max-h-64 rounded-lg border border-emerald-200 object-cover"
                  />
                )}
                {complaint.citizen_feedback && (
                  <div className="mt-3 rounded bg-white p-3 text-xs text-slate-700 border border-slate-200">
                    <strong>Citizen Feedback ({complaint.citizen_verification_status}):</strong>{" "}
                    {complaint.citizen_feedback}
                  </div>
                )}
                {complaint.authority_response && (
                  <div className="mt-2 rounded bg-white p-3 text-xs text-slate-700 border border-blue-200">
                    <strong>Authority Response:</strong> {complaint.authority_response}
                  </div>
                )}
              </div>
            )}

            {/* Citizen Resolution Confirmation / Reopen */}
            {isOwner && complaint.status === "RESOLVED_PENDING_CONFIRMATION" && (
              <div className="rounded-xl border border-teal-200 bg-white p-6 shadow-sm space-y-4">
                <h3 className="text-base font-semibold text-slate-900">
                  Verify Resolution Outcome
                </h3>
                <p className="text-xs text-slate-600">
                  The municipal authority marked this issue as resolved. Confirm if the problem is fixed, or reopen if it persists.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                    <h4 className="text-xs font-bold uppercase text-emerald-800">
                      Confirm Resolved
                    </h4>
                    <textarea
                      rows={2}
                      value={confirmFeedback}
                      onChange={(e) => setConfirmFeedback(e.target.value)}
                      placeholder="Optional confirmation note..."
                      className="w-full rounded border border-slate-300 bg-white p-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleConfirmResolution}
                      className="w-full rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Confirm &amp; Close Complaint
                    </button>
                  </div>

                  <form
                    onSubmit={handleReopen}
                    className="rounded-lg border border-rose-200 bg-rose-50/50 p-4 space-y-3"
                  >
                    <h4 className="text-xs font-bold uppercase text-rose-800">
                      Dispute &amp; Reopen
                    </h4>
                    <textarea
                      rows={2}
                      required
                      minLength={10}
                      value={reopenReason}
                      onChange={(e) => setReopenReason(e.target.value)}
                      placeholder="Explain why the issue remains unresolved (min 10 chars)..."
                      className="w-full rounded border border-slate-300 bg-white p-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reopen Complaint
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* Community Verification Widget */}
            {isCitizen && !isOwner && complaint.status !== "CLOSED" && (
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <Users className="h-4 w-4 text-civic-blue" />
                  Community Verification
                </h3>
                {complaint.user_has_verified ? (
                  <p className="mt-2 text-xs font-medium text-emerald-700">
                    You have already submitted your verification for this issue.
                  </p>
                ) : (
                  <form onSubmit={handleVerify} className="mt-3 space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <select
                        value={verifyType}
                        onChange={(e) => setVerifyType(e.target.value)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      >
                        <option value="CONFIRMED">Confirm Issue Exists</option>
                        <option value="WORSENED">Issue Has Worsened</option>
                        <option value="NOT_EXISTS">Issue No Longer Exists</option>
                      </select>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp"
                        onChange={(e) => setVerifyFile(e.target.files?.[0] || null)}
                        className="text-xs text-slate-600"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={verifyComment}
                      onChange={(e) => setVerifyComment(e.target.value)}
                      placeholder="Add on-site observation..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-civic-blue px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Submit Verification
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Community Verifications List */}
            {complaint.verifications?.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-sm font-semibold text-slate-900">
                  Community Verification Log ({complaint.verifications.length})
                </h3>
                <div className="mt-3 space-y-2.5">
                  {complaint.verifications.map((v) => (
                    <div
                      key={v.id}
                      className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">
                          {v.citizen_name} ({v.verification_type})
                        </span>
                        <span className="text-slate-400">
                          {formatDateTime(v.created_at)}
                        </span>
                      </div>
                      {v.comment && <p className="mt-1 text-slate-600">{v.comment}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Lifecycle History */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Clock className="h-4 w-4 text-slate-500" />
                Audit &amp; Lifecycle Timeline
              </h3>
              <div className="mt-4 space-y-3 border-l-2 border-slate-200 pl-4">
                {complaint.history?.map((h) => (
                  <div key={h.id} className="text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-civic-navy">
                        {h.action_type}
                      </span>
                      <span className="text-slate-500">→ {h.new_status}</span>
                      <span className="text-slate-400">
                        {formatDateTime(h.created_at)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-600">{h.note}</p>
                    {h.changed_by_name && (
                      <p className="text-[11px] text-slate-400">
                        By {h.changed_by_name} ({h.changed_by_role})
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Sidebar Column */}
          <div className="space-y-6 lg:col-span-4">
            <PriorityBreakdownCard complaint={complaint} />

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <MapPin className="h-4 w-4 text-civic-blue" />
                Issue Coordinates
              </h3>
              <CivicMap
                complaints={[complaint]}
                center={[Number(complaint.latitude), Number(complaint.longitude)]}
                zoom={15}
                height="220px"
              />
            </div>

            {complaint.escalations?.length > 0 && (
              <div className="rounded-xl border border-red-200 bg-red-50/50 p-4 shadow-sm">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-red-800">
                  <AlertTriangle className="h-4 w-4" />
                  SLA Escalation Records
                </h3>
                <div className="mt-2 space-y-2 text-xs text-red-900">
                  {complaint.escalations.map((esc) => (
                    <div key={esc.id} className="rounded bg-white p-2.5 border border-red-100">
                      <p className="font-semibold">Stage {esc.stage}</p>
                      <p className="mt-0.5 text-slate-700">{esc.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Authority & Admin Controls */}
            {isAuthorityOrAdmin && (
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
                <h3 className="text-sm font-bold uppercase tracking-wide text-civic-navy">
                  Authority Management
                </h3>

                <form onSubmit={handleAssign} className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-600">
                    Assign Officer
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={assignAuthId}
                      onChange={(e) => setAssignAuthId(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                    >
                      {authorities.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.full_name} ({a.department_name || "No Dept"})
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={busy || !assignAuthId}
                      className="rounded-lg bg-civic-navy px-3 py-2 text-xs font-semibold text-white"
                    >
                      Assign
                    </button>
                  </div>
                </form>

                {availableNextStatuses().length > 0 && (
                  <form onSubmit={handleStatusUpdate} className="space-y-3 border-t border-slate-100 pt-4">
                    <label className="block text-xs font-semibold text-slate-600">
                      Update Workflow Status
                    </label>
                    <select
                      required
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                    >
                      <option value="">Select next status...</option>
                      {availableNextStatuses().map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="Progress note..."
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                    />
                    {nextStatus === "RESOLVED_PENDING_CONFIRMATION" && (
                      <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                        <textarea
                          rows={3}
                          required
                          minLength={10}
                          value={resolutionDesc}
                          onChange={(e) => setResolutionDesc(e.target.value)}
                          placeholder="Required: Describe work completed (min 10 chars)..."
                          className="w-full rounded border border-slate-300 bg-white p-2 text-xs"
                        />
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp"
                          onChange={(e) => setResolutionImg(e.target.files?.[0] || null)}
                          className="text-[11px]"
                        />
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={busy || !nextStatus}
                      className="w-full rounded-lg bg-civic-blue px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Apply Status Transition
                    </button>
                  </form>
                )}

                <form onSubmit={handleAuthorityRespond} className="space-y-2 border-t border-slate-100 pt-4">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <MessageSquare className="h-3.5 w-3.5" />
                    Respond to Citizen
                  </label>
                  <textarea
                    rows={2}
                    required
                    minLength={5}
                    value={authorityReply}
                    onChange={(e) => setAuthorityReply(e.target.value)}
                    placeholder="Official update or response..."
                    className="w-full rounded-lg border border-slate-300 p-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    Send Response
                  </button>
                </form>

                {isAdmin && (
                  <form onSubmit={handleOverridePriority} className="space-y-2 border-t border-slate-100 pt-4">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Admin Priority Override
                    </label>
                    <select
                      value={overrideLevel}
                      onChange={(e) => setOverrideLevel(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                    >
                      <option value="CRITICAL">CRITICAL</option>
                      <option value="HIGH">HIGH</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="LOW">LOW</option>
                    </select>
                    <textarea
                      rows={2}
                      required
                      minLength={10}
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="Required override justification (min 10 chars)..."
                      className="w-full rounded-lg border border-slate-300 p-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                    >
                      Override Priority
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  );
}
