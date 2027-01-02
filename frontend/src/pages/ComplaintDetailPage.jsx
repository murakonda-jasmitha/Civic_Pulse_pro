import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ChatText,
  Check,
  CheckCircle,
  Clock,
  LinkSimple,
  MagnifyingGlassPlus,
  MapPin,
  ShieldWarning,
  Users,
  Warning,
} from "@phosphor-icons/react";
import { AppLayout } from "../components/AppLayout";
import { CivicMap } from "../components/CivicMap";
import { ErrorBanner } from "../components/LoadingState";
import { Modal } from "../components/Modal";
import { PriorityBreakdownCard } from "../components/PriorityBreakdownCard";
import { OverdueBadge, PriorityBadge, StatusBadge } from "../components/StatusBadge";
import { Button, Card, StatCardSkeleton, TableSkeleton } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getApiErrorMessage } from "../services/api";
import { complaintsApi, metaApi } from "../services/civicService";
import {
  formatDateTime,
  formatRelativeDeadline,
  resolveMediaUrl,
  STATUS_META,
} from "../utils/formatters";

const LIFECYCLE_STEPS = [
  { key: "REPORTED", label: "Reported" },
  { key: "UNDER_REVIEW", label: "Under Review" },
  { key: "ASSIGNED", label: "Assigned" },
  { key: "IN_PROGRESS", label: "In Progress" },
  { key: "RESOLVED_PENDING_CONFIRMATION", label: "Awaiting Citizen" },
  { key: "CLOSED", label: "Closed" },
];

export function ComplaintDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();

  const [complaint, setComplaint] = useState(null);
  const [authorities, setAuthorities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lightboxImage, setLightboxImage] = useState(null);
  const [controlTab, setControlTab] = useState("assign");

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
          data.department ? { department: data.department } : {}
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
    try {
      await fn();
      toast.success(successText, "Action completed");
      await load();
    } catch (err) {
      const msg = getApiErrorMessage(err);
      setError(msg);
      toast.error(msg);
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
    runAction(
      () => complaintsApi.verify(id, fd),
      "Community verification recorded."
    );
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
      `Complaint status updated to ${(STATUS_META[nextStatus] || {}).label || nextStatus}.`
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
    if (cur === "UNDER_REVIEW") {
      return ["ASSIGNED", "IN_PROGRESS", "RESOLVED_PENDING_CONFIRMATION"];
    }
    if (cur === "ASSIGNED") {
      return ["IN_PROGRESS", "RESOLVED_PENDING_CONFIRMATION"];
    }
    if (cur === "IN_PROGRESS") return ["RESOLVED_PENDING_CONFIRMATION"];
    if (cur === "REOPENED") {
      return [
        "UNDER_REVIEW",
        "ASSIGNED",
        "IN_PROGRESS",
        "RESOLVED_PENDING_CONFIRMATION",
      ];
    }
    return [];
  };

  const activeStageIndex = LIFECYCLE_STEPS.findIndex(
    (s) => s.key === complaint?.status
  );

  const backTarget =
    user?.role === "ADMIN"
      ? "/admin/complaints"
      : user?.role === "AUTHORITY"
      ? "/authority/complaints"
      : "/citizen/complaints";

  return (
    <AppLayout
      title={
        complaint
          ? `${complaint.reference_id} | ${complaint.title}`
          : "Complaint Details"
      }
      subtitle={
        complaint
          ? `${complaint.category_name} | ${complaint.department_name}`
          : ""
      }
    >
      <div className="mb-4">
        <Link
          to={backTarget}
          className="inline-flex items-center gap-2 rounded-lg px-2 py-1 caption-4 text-slate-600 hover:text-civic-navy civic-focus"
        >
          <ArrowLeft className="h-4 w-4" weight="bold" />
          <span>Back to complaints list</span>
        </Link>
      </div>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      {loading || !complaint ? (
        <div className="space-y-6">
          <StatCardSkeleton count={4} />
          <TableSkeleton rows={5} columns={4} />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Horizontal Lifecycle Progress Tracker */}
          <Card padding="md">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <span className="caption-3 uppercase tracking-wide text-slate-500">
                Accountability lifecycle
              </span>
              {complaint.status === "REOPENED" && (
                <span className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 caption-3 text-rose-700">
                  Disputed and reopened by citizen
                </span>
              )}
            </div>
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {LIFECYCLE_STEPS.map((stage, idx) => {
                const isDone =
                  activeStageIndex >= 0 && idx < activeStageIndex;
                const isCurrent = stage.key === complaint.status;
                return (
                  <div
                    key={stage.key}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 caption-4 ${
                      isCurrent
                        ? "border-civic-navy bg-civic-navy text-white"
                        : isDone
                        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                        : "border-slate-200 bg-civic-subtle text-slate-500"
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono caption-5 ${
                        isCurrent
                          ? "bg-white text-civic-navy"
                          : isDone
                          ? "bg-emerald-600 text-white"
                          : "bg-white text-slate-500 border border-slate-200"
                      }`}
                    >
                      {isDone ? <Check className="h-3 w-3" weight="bold" /> : idx + 1}
                    </span>
                    <span className="truncate">{stage.label}</span>
                  </div>
                );
              })}
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Main Column */}
            <div className="space-y-6 lg:col-span-8">
              <Card padding="lg">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={complaint.status} />
                  <PriorityBadge
                    level={complaint.effective_priority_level}
                    score={complaint.priority_score}
                    overridden={complaint.is_priority_overridden}
                  />
                  <OverdueBadge isOverdue={complaint.is_overdue} />
                  {complaint.duplicate_of && (
                    <Link
                      to={`/complaints/${complaint.duplicate_of}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-civic-subtle px-2 py-1 caption-4 text-slate-700 hover:border-civic-blue"
                    >
                      <LinkSimple className="h-3.5 w-3.5" weight="bold" />
                      <span>Linked to {complaint.duplicate_of_reference}</span>
                    </Link>
                  )}
                </div>

                <p className="mt-4 whitespace-pre-line body-6 text-slate-700">
                  {complaint.description}
                </p>

                <div className="mt-6 grid gap-3 rounded-xl border border-slate-200 bg-civic-subtle p-4 caption-2 sm:grid-cols-2">
                  <div>
                    <span className="caption-3 uppercase text-slate-500 block">
                      Location
                    </span>
                    <span className="text-slate-900">{complaint.address}</span>
                  </div>
                  <div>
                    <span className="caption-3 uppercase text-slate-500 block">
                      Ward
                    </span>
                    <span className="text-slate-900">
                      {complaint.ward || "Unspecified"}
                    </span>
                  </div>
                  <div>
                    <span className="caption-3 uppercase text-slate-500 block">
                      Reported by
                    </span>
                    <span className="text-slate-900">{complaint.citizen_name}</span>
                  </div>
                  <div>
                    <span className="caption-3 uppercase text-slate-500 block">
                      Assigned officer
                    </span>
                    <span className="text-slate-900">
                      {complaint.assigned_authority_name || "Pending assignment"}
                    </span>
                  </div>
                  <div>
                    <span className="caption-3 uppercase text-slate-500 block">
                      SLA deadline
                    </span>
                    <span className="font-mono text-slate-900">
                      {formatDateTime(complaint.sla_deadline)} (
                      {formatRelativeDeadline(
                        complaint.sla_deadline,
                        complaint.status
                      )}
                      )
                    </span>
                  </div>
                  <div>
                    <span className="caption-3 uppercase text-slate-500 block">
                      Corroboration
                    </span>
                    <span className="text-slate-900">
                      {complaint.linked_reports_count} duplicate(s) |{" "}
                      {complaint.verifications_count} verification(s)
                    </span>
                  </div>
                </div>

                {complaint.ai_summary && (
                  <div className="mt-4 rounded-xl border border-blue-200 bg-civic-sky p-4 caption-2 text-slate-700">
                    <span className="caption-3 block text-civic-navy">
                      Triage summary ({complaint.ai_analysis_source})
                    </span>
                    <p className="mt-1">{complaint.ai_summary}</p>
                  </div>
                )}
              </Card>

              {/* Linked Duplicates Panel */}
              {complaint.linked_duplicates_list?.length > 0 && (
                <Card padding="lg">
                  <h3 className="title-3 text-slate-900">
                    Linked duplicate reports ({complaint.linked_duplicates_list.length})
                  </h3>
                  <div className="mt-3 space-y-2">
                    {complaint.linked_duplicates_list.map((dup) => (
                      <Link
                        key={dup.id}
                        to={`/complaints/${dup.id}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-civic-subtle p-3 caption-4 hover:border-civic-blue"
                      >
                        <div>
                          <span className="font-mono text-civic-navy">
                            {dup.reference_id}
                          </span>
                          <span className="ml-2 text-slate-900">{dup.title}</span>
                        </div>
                        <span className="caption-5 text-slate-500">
                          {dup.citizen_name} | {formatDateTime(dup.created_at)}
                        </span>
                      </Link>
                    ))}
                  </div>
                </Card>
              )}

              {/* Evidence Gallery */}
              {complaint.images?.length > 0 && (
                <Card padding="lg">
                  <h3 className="title-3 text-slate-900">
                    Photographic evidence ({complaint.images.length})
                  </h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    {complaint.images.map((img) => {
                      const src = resolveMediaUrl(img.image);
                      return (
                        <button
                          key={img.id}
                          type="button"
                          onClick={() =>
                            setLightboxImage({
                              src,
                              caption: img.caption || img.image_type,
                            })
                          }
                          className="group overflow-hidden rounded-xl border border-slate-200 bg-civic-subtle text-left transition duration-hover ease-civic hover:border-civic-blue civic-focus"
                        >
                          <div className="relative">
                            <img
                              src={src}
                              alt={img.caption || img.image_type}
                              className="h-40 w-full object-cover"
                            />
                            <span className="absolute right-2 top-2 rounded-lg bg-slate-900/70 p-1 text-white opacity-0 transition group-hover:opacity-100">
                              <MagnifyingGlassPlus className="h-4 w-4" weight="bold" />
                            </span>
                          </div>
                          <div className="p-2 caption-5 text-slate-600">
                            <span className="font-semibold text-slate-800">
                              {img.image_type}
                            </span>
                            {img.caption ? ` | ${img.caption}` : ""}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </Card>
              )}

              {/* Resolution Section */}
              {(complaint.resolution_description ||
                complaint.resolution_image ||
                complaint.authority_response) && (
                <Card
                  padding="lg"
                  className="border-emerald-200 bg-emerald-50/40 space-y-3"
                >
                  <h3 className="flex items-center gap-2 title-3 text-emerald-950">
                    <CheckCircle className="h-5 w-5 text-emerald-600" weight="fill" />
                    <span>Authority resolution and official response</span>
                  </h3>
                  {complaint.resolution_description && (
                    <p className="body-6 text-slate-700">
                      {complaint.resolution_description}
                    </p>
                  )}
                  {complaint.resolution_image && (
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxImage({
                          src: resolveMediaUrl(complaint.resolution_image),
                          caption: "Resolution evidence",
                        })
                      }
                      className="block overflow-hidden rounded-xl border border-emerald-200 civic-focus"
                    >
                      <img
                        src={resolveMediaUrl(complaint.resolution_image)}
                        alt="Resolution evidence"
                        className="max-h-64 object-cover"
                      />
                    </button>
                  )}
                  {complaint.citizen_feedback && (
                    <div className="rounded-xl border border-slate-200 bg-white p-3 caption-2 text-slate-700">
                      <strong>
                        Citizen feedback ({complaint.citizen_verification_status}):
                      </strong>{" "}
                      {complaint.citizen_feedback}
                    </div>
                  )}
                  {complaint.authority_response && (
                    <div className="rounded-xl border border-blue-200 bg-white p-3 caption-2 text-slate-700">
                      <strong>Authority response:</strong>{" "}
                      {complaint.authority_response}
                    </div>
                  )}
                </Card>
              )}

              {/* Citizen Resolution Confirmation / Reopen */}
              {isOwner && complaint.status === "RESOLVED_PENDING_CONFIRMATION" && (
                <Card padding="lg" className="border-teal-300 space-y-4">
                  <div>
                    <h3 className="title-2 text-slate-900">
                      Verify resolution outcome
                    </h3>
                    <p className="body-6 mt-1 text-slate-600">
                      The municipal authority marked this issue as resolved. Confirm
                      closure if the repair is complete, or reopen if the issue persists.
                    </p>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                      <h4 className="caption-3 uppercase text-emerald-900">
                        Confirm resolved
                      </h4>
                      <textarea
                        rows={2}
                        value={confirmFeedback}
                        onChange={(e) => setConfirmFeedback(e.target.value)}
                        placeholder="Optional confirmation note..."
                        className="w-full rounded-lg border border-slate-300 bg-white p-2 caption-2"
                      />
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        loading={busy}
                        onClick={handleConfirmResolution}
                        className="w-full bg-emerald-600 border-emerald-600 hover:bg-emerald-700"
                      >
                        Confirm and close complaint
                      </Button>
                    </div>

                    <form
                      onSubmit={handleReopen}
                      className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 space-y-3"
                    >
                      <h4 className="caption-3 uppercase text-rose-900">
                        Dispute and reopen
                      </h4>
                      <textarea
                        rows={2}
                        required
                        minLength={10}
                        value={reopenReason}
                        onChange={(e) => setReopenReason(e.target.value)}
                        placeholder="Explain why the issue remains unresolved (min 10 chars)..."
                        className="w-full rounded-lg border border-slate-300 bg-white p-2 caption-2"
                      />
                      <Button
                        type="submit"
                        variant="danger"
                        size="sm"
                        icon={ArrowCounterClockwise}
                        loading={busy}
                        className="w-full"
                      >
                        Reopen complaint
                      </Button>
                    </form>
                  </div>
                </Card>
              )}

              {/* Community Verification Widget */}
              {isCitizen && !isOwner && complaint.status !== "CLOSED" && (
                <Card padding="lg">
                  <h3 className="flex items-center gap-2 title-3 text-slate-900">
                    <Users className="h-5 w-5 text-civic-blue" weight="duotone" />
                    <span>Community verification</span>
                  </h3>
                  {complaint.user_has_verified ? (
                    <p className="caption-2 mt-2 text-emerald-700">
                      You have already submitted your verification for this issue.
                    </p>
                  ) : (
                    <form onSubmit={handleVerify} className="mt-4 space-y-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <select
                          value={verifyType}
                          onChange={(e) => setVerifyType(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 body-6"
                        >
                          <option value="CONFIRMED">Confirm issue exists</option>
                          <option value="WORSENED">Issue has worsened</option>
                          <option value="NOT_EXISTS">Issue no longer exists</option>
                        </select>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp"
                          onChange={(e) => setVerifyFile(e.target.files?.[0] || null)}
                          className="caption-4 text-slate-600"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={verifyComment}
                        onChange={(e) => setVerifyComment(e.target.value)}
                        placeholder="Add on site observation..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
                      />
                      <Button type="submit" variant="accent" size="sm" loading={busy}>
                        Submit verification
                      </Button>
                    </form>
                  )}
                </Card>
              )}

              {/* Community Verifications List */}
              {complaint.verifications?.length > 0 && (
                <Card padding="lg">
                  <h3 className="title-3 text-slate-900">
                    Community verification log ({complaint.verifications.length})
                  </h3>
                  <div className="mt-3 space-y-2">
                    {complaint.verifications.map((v) => (
                      <div
                        key={v.id}
                        className="rounded-xl border border-slate-200 bg-civic-subtle p-3 caption-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="title-4 text-slate-900">
                            {v.citizen_name} ({v.verification_type})
                          </span>
                          <span className="caption-5 text-slate-500">
                            {formatDateTime(v.created_at)}
                          </span>
                        </div>
                        {v.comment && (
                          <p className="mt-1 text-slate-600">{v.comment}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>
              )}

              {/* Audit & Lifecycle Timeline */}
              <Card padding="lg">
                <h3 className="flex items-center gap-2 title-3 text-slate-900">
                  <Clock className="h-5 w-5 text-slate-500" weight="bold" />
                  <span>Audit and lifecycle timeline</span>
                </h3>
                <div className="mt-4 space-y-4">
                  {complaint.history?.map((h) => (
                    <div
                      key={h.id}
                      className="rounded-xl border border-slate-200 bg-civic-subtle p-3 caption-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="caption-3 text-civic-navy">
                          {h.action_type} ({h.new_status})
                        </span>
                        <span className="caption-5 text-slate-500">
                          {formatDateTime(h.created_at)}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-700">{h.note}</p>
                      {h.changed_by_name && (
                        <p className="caption-5 mt-1 text-slate-500">
                          By {h.changed_by_name} ({h.changed_by_role})
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            {/* Sidebar Column */}
            <div className="space-y-6 lg:col-span-4">
              <PriorityBreakdownCard complaint={complaint} />

              <Card padding="md">
                <h3 className="mb-3 flex items-center gap-2 title-4 text-slate-900">
                  <MapPin className="h-4 w-4 text-civic-blue" weight="fill" />
                  <span>Issue coordinates</span>
                </h3>
                <CivicMap
                  complaints={[complaint]}
                  center={[Number(complaint.latitude), Number(complaint.longitude)]}
                  zoom={15}
                  height="220px"
                />
                <p className="caption-5 mt-2 font-mono text-slate-500">
                  {complaint.latitude}, {complaint.longitude}
                </p>
              </Card>

              {complaint.escalations?.length > 0 && (
                <Card padding="md" className="border-red-200 bg-red-50/50">
                  <h3 className="flex items-center gap-2 title-4 text-red-900">
                    <Warning className="h-4 w-4" weight="fill" />
                    <span>SLA escalation records</span>
                  </h3>
                  <div className="mt-3 space-y-2 caption-4 text-red-900">
                    {complaint.escalations.map((esc) => (
                      <div
                        key={esc.id}
                        className="rounded-xl border border-red-200 bg-white p-3"
                      >
                        <p className="caption-3 text-red-800">Stage {esc.stage}</p>
                        <p className="caption-5 mt-1 text-slate-700">{esc.reason}</p>
                      </div>
                    ))}
                  </div>
                </Card>
              )}

              {/* Authority & Admin Controls */}
              {isAuthorityOrAdmin && (
                <Card padding="lg" className="space-y-4">
                  <h3 className="caption-3 uppercase tracking-wide text-civic-navy">
                    Authority and admin controls
                  </h3>

                  <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-civic-subtle p-1">
                    {[
                      { id: "assign", label: "Assign" },
                      { id: "status", label: "Status" },
                      { id: "respond", label: "Respond" },
                      ...(isAdmin ? [{ id: "override", label: "Override" }] : []),
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setControlTab(tab.id)}
                        className={`flex-1 rounded-lg px-2 py-1 button-xsm transition duration-hover ease-civic civic-focus ${
                          controlTab === tab.id
                            ? "bg-white text-civic-navy shadow-card"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {controlTab === "assign" && (
                    <form onSubmit={handleAssign} className="space-y-3">
                      <label className="caption-3 block text-slate-600">
                        Assign officer
                      </label>
                      <select
                        value={assignAuthId}
                        onChange={(e) => setAssignAuthId(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6"
                      >
                        {authorities.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.full_name} ({a.department_name || "No dept"})
                          </option>
                        ))}
                      </select>
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={!assignAuthId}
                        loading={busy}
                        className="w-full"
                      >
                        Assign officer
                      </Button>
                    </form>
                  )}

                  {controlTab === "status" && (
                    <>
                      {availableNextStatuses().length === 0 ? (
                        <p className="caption-2 text-slate-600">
                          No staff status transitions available from{" "}
                          <strong>{complaint.status}</strong>.
                        </p>
                      ) : (
                        <form onSubmit={handleStatusUpdate} className="space-y-3">
                          <label className="caption-3 block text-slate-600">
                            Next workflow stage
                          </label>
                          <select
                            required
                            value={nextStatus}
                            onChange={(e) => setNextStatus(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6"
                          >
                            <option value="">Select next status...</option>
                            {availableNextStatuses().map((s) => (
                              <option key={s} value={s}>
                                {(STATUS_META[s] || {}).label || s}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={statusNote}
                            onChange={(e) => setStatusNote(e.target.value)}
                            placeholder="Progress note..."
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 body-6"
                          />
                          {nextStatus === "RESOLVED_PENDING_CONFIRMATION" && (
                            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                              <textarea
                                rows={3}
                                required
                                minLength={10}
                                value={resolutionDesc}
                                onChange={(e) => setResolutionDesc(e.target.value)}
                                placeholder="Required: describe completed work (min 10 chars)..."
                                className="w-full rounded-lg border border-slate-300 bg-white p-2 caption-2"
                              />
                              <input
                                type="file"
                                accept=".jpg,.jpeg,.png,.webp"
                                onChange={(e) =>
                                  setResolutionImg(e.target.files?.[0] || null)
                                }
                                className="caption-5"
                              />
                            </div>
                          )}
                          <Button
                            type="submit"
                            variant="accent"
                            size="sm"
                            disabled={!nextStatus}
                            loading={busy}
                            className="w-full"
                          >
                            Apply status transition
                          </Button>
                        </form>
                      )}
                    </>
                  )}

                  {controlTab === "respond" && (
                    <form onSubmit={handleAuthorityRespond} className="space-y-3">
                      <label className="flex items-center gap-1 caption-3 text-slate-600">
                        <ChatText className="h-4 w-4" weight="bold" />
                        <span>Official response to citizen</span>
                      </label>
                      <textarea
                        rows={3}
                        required
                        minLength={5}
                        value={authorityReply}
                        onChange={(e) => setAuthorityReply(e.target.value)}
                        placeholder="Official update or inspection response..."
                        className="w-full rounded-lg border border-slate-300 p-2 body-6"
                      />
                      <Button
                        type="submit"
                        variant="secondary"
                        size="sm"
                        loading={busy}
                        className="w-full"
                      >
                        Send response
                      </Button>
                    </form>
                  )}

                  {controlTab === "override" && isAdmin && (
                    <form onSubmit={handleOverridePriority} className="space-y-3">
                      <label className="flex items-center gap-1 caption-3 text-amber-800">
                        <ShieldWarning className="h-4 w-4" weight="fill" />
                        <span>Admin priority override</span>
                      </label>
                      <select
                        value={overrideLevel}
                        onChange={(e) => setOverrideLevel(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 body-6"
                      >
                        <option value="CRITICAL">CRITICAL</option>
                        <option value="HIGH">HIGH</option>
                        <option value="MEDIUM">MEDIUM</option>
                        <option value="LOW">LOW</option>
                      </select>
                      <textarea
                        rows={3}
                        required
                        minLength={10}
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                        placeholder="Required override justification (min 10 chars)..."
                        className="w-full rounded-lg border border-slate-300 p-2 body-6"
                      />
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        loading={busy}
                        className="w-full bg-amber-600 border-amber-600 hover:bg-amber-700"
                      >
                        Override priority
                      </Button>
                    </form>
                  )}
                </Card>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Modal */}
      <Modal
        open={Boolean(lightboxImage)}
        title={lightboxImage?.caption || "Evidence preview"}
        onClose={() => setLightboxImage(null)}
        maxWidth="max-w-3xl"
      >
        {lightboxImage && (
          <img
            src={lightboxImage.src}
            alt={lightboxImage.caption}
            className="max-h-[75vh] w-full rounded-xl object-contain bg-slate-100"
          />
        )}
      </Modal>
    </AppLayout>
  );
}
