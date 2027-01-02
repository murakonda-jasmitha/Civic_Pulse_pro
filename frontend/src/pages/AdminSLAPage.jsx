import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowsClockwise,
  Clock,
  Info,
  Warning,
} from "@phosphor-icons/react";
import { AppLayout } from "../components/AppLayout";
import { EmptyState, ErrorBanner } from "../components/LoadingState";
import { OverdueBadge, PriorityBadge, StatusBadge } from "../components/StatusBadge";
import { Button, Card, CardHeader, StatCardSkeleton } from "../components/ui";
import { useToast } from "../context/ToastContext";
import { getApiErrorMessage } from "../services/api";
import { complaintsApi, metaApi } from "../services/civicService";
import { formatDateTime, formatRelativeDeadline } from "../utils/formatters";

export function AdminSLAPage() {
  const toast = useToast();
  const [configs, setConfigs] = useState([]);
  const [overdueList, setOverdueList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [runningScan, setRunningScan] = useState(false);
  const [error, setError] = useState("");
  const [scanSummary, setScanSummary] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [slaRes, overdueRes] = await Promise.all([
        metaApi.getSLAConfigs(),
        complaintsApi.overdue().catch(() => ({ results: [] })),
      ]);
      setConfigs(slaRes || []);
      setOverdueList(overdueRes?.results || []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load SLA configurations."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleFieldChange = (id, field, value) => {
    setConfigs((prev) =>
      prev.map((c) => (c.id === id ? { ...c, [field]: value } : c))
    );
  };

  const handleSave = async (cfg) => {
    setSavingId(cfg.id);
    setError("");
    try {
      await metaApi.updateSLAConfig(cfg.id, {
        resolution_hours: Number(cfg.resolution_hours),
        warning_threshold_percent: Number(cfg.warning_threshold_percent),
        duplicate_radius_meters: Number(cfg.duplicate_radius_meters),
        auto_escalate: cfg.auto_escalate,
        is_active: cfg.is_active,
      });
      toast.success(
        `Updated ${cfg.priority_level} SLA policy (${cfg.resolution_hours}h, ${cfg.duplicate_radius_meters}m radius).`,
        "SLA policy saved"
      );
      load();
    } catch (err) {
      const msg = getApiErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setSavingId(null);
    }
  };

  const handleRunEscalation = async () => {
    setRunningScan(true);
    setError("");
    setScanSummary("");
    try {
      const res = await complaintsApi.runSlaCheck();
      const text = `Escalation scan complete: ${res.checked} checked, ${res.overdue_count} overdue, ${res.escalations_created} new escalation(s), ${res.notifications_sent} notification(s) sent.`;
      setScanSummary(text);
      toast.info(text, "SLA escalation check");
      load();
    } catch (err) {
      const msg = getApiErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setRunningScan(false);
    }
  };

  return (
    <AppLayout
      title="SLA Policies and Escalation Governance"
      subtitle="Configure resolution windows per priority tier, Haversine duplicate radius, and run escalation checks"
    >
      <Card padding="md" className="mb-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="rounded-lg border border-blue-200 bg-civic-sky p-2 text-civic-blue shrink-0">
              <Info className="h-4 w-4" weight="fill" />
            </div>
            <p className="caption-2 text-slate-600">
              SLA tiers correspond to the four fixed priority levels (Critical, High,
              Medium, Low). Updating duplicate radius synchronizes across all tiers.
              Escalations trigger at breach (Stage 1), 24h overdue (Stage 2), and
              72h overdue (Stage 3).
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="md"
            icon={ArrowsClockwise}
            loading={runningScan}
            onClick={handleRunEscalation}
            className="shrink-0"
          >
            {runningScan ? "Scanning SLA" : "Execute overdue check"}
          </Button>
        </div>
      </Card>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      {scanSummary && (
        <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 caption-1 text-emerald-900">
          {scanSummary}
        </div>
      )}

      {loading ? (
        <StatCardSkeleton count={4} />
      ) : (
        <div className="space-y-6">
          {/* SLA Policy Cards */}
          <div className="grid gap-4 md:grid-cols-2">
            {configs.map((cfg) => (
              <Card key={cfg.id} padding="lg" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <PriorityBadge level={cfg.priority_level} />
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 caption-4 text-slate-700">
                      <input
                        type="checkbox"
                        checked={cfg.auto_escalate}
                        onChange={(e) =>
                          handleFieldChange(
                            cfg.id,
                            "auto_escalate",
                            e.target.checked
                          )
                        }
                      />
                      <span>Auto escalate</span>
                    </label>
                    <label className="flex items-center gap-2 caption-4 text-slate-700">
                      <input
                        type="checkbox"
                        checked={cfg.is_active}
                        onChange={(e) =>
                          handleFieldChange(cfg.id, "is_active", e.target.checked)
                        }
                      />
                      <span>Active</span>
                    </label>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="caption-3 block uppercase text-slate-500">
                      SLA hours
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={cfg.resolution_hours}
                      onChange={(e) =>
                        handleFieldChange(
                          cfg.id,
                          "resolution_hours",
                          e.target.value
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono body-6"
                    />
                  </div>
                  <div>
                    <label className="caption-3 block uppercase text-slate-500">
                      Warning %
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={99}
                      value={cfg.warning_threshold_percent}
                      onChange={(e) =>
                        handleFieldChange(
                          cfg.id,
                          "warning_threshold_percent",
                          e.target.value
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono body-6"
                    />
                  </div>
                  <div>
                    <label className="caption-3 block uppercase text-slate-500">
                      Dup radius (m)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={5000}
                      value={cfg.duplicate_radius_meters}
                      onChange={(e) =>
                        handleFieldChange(
                          cfg.id,
                          "duplicate_radius_meters",
                          e.target.value
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono body-6"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="caption-5 text-slate-500">
                    {cfg.updated_by_username
                      ? `Updated by ${cfg.updated_by_username} (${formatDateTime(cfg.updated_at)})`
                      : `Updated ${formatDateTime(cfg.updated_at)}`}
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={savingId === cfg.id}
                    onClick={() => handleSave(cfg)}
                  >
                    Save {cfg.priority_level} policy
                  </Button>
                </div>
              </Card>
            ))}
          </div>

          {/* Overdue Complaints & Escalation Monitor */}
          <Card padding="lg">
            <CardHeader
              title={`Active overdue complaints (${overdueList.length})`}
              subtitle="Complaints exceeding SLA deadlines (excludes Closed and Pending Confirmation)"
              action={
                <Link
                  to="/admin/complaints"
                  className="inline-flex items-center gap-1 button-sm text-civic-blue hover:underline civic-focus rounded"
                >
                  <span>Registry</span>
                  <ArrowRight className="h-4 w-4" weight="bold" />
                </Link>
              }
            />

            {overdueList.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="Zero overdue complaints"
                  description="All active city complaints are currently within SLA resolution deadlines."
                />
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {overdueList.map((c) => (
                  <Link
                    key={c.id}
                    to={`/complaints/${c.id}`}
                    className="rounded-xl border border-red-200 bg-red-50/40 p-4 transition duration-hover ease-civic hover:border-red-400 hover:bg-red-50 civic-focus"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono caption-3 text-civic-navy">
                        {c.reference_id}
                      </span>
                      <OverdueBadge isOverdue />
                    </div>
                    <p className="title-4 mt-2 text-slate-900">{c.title}</p>
                    <p className="caption-5 mt-1 text-slate-600">
                      {c.department_name} | {c.assigned_authority_name || "Unassigned"}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge status={c.status} />
                      <span className="inline-flex items-center gap-1 font-mono caption-4 text-red-700">
                        <Warning className="h-3.5 w-3.5" weight="fill" />
                        <span>{formatRelativeDeadline(c.sla_deadline, c.status)}</span>
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </AppLayout>
  );
}
