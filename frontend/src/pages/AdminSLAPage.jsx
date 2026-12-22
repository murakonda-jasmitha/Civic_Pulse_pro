import React, { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { AppLayout } from "../components/AppLayout";
import { ErrorBanner, LoadingSpinner } from "../components/LoadingState";
import { PriorityBadge } from "../components/StatusBadge";
import { getApiErrorMessage } from "../services/api";
import { complaintsApi, metaApi } from "../services/civicService";

export function AdminSLAPage() {
  const [configs, setConfigs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await metaApi.getSLAConfigs();
      setConfigs(res);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleFieldChange = (id, field, value) => {
    setConfigs((prev) =>
      prev.map((c) => (c.id === id ? { ...c, [field]: value } : c))
    );
  };

  const handleSave = async (cfg) => {
    setError("");
    setMessage("");
    try {
      await metaApi.updateSLAConfig(cfg.id, {
        resolution_hours: Number(cfg.resolution_hours),
        warning_threshold_percent: Number(cfg.warning_threshold_percent),
        duplicate_radius_meters: Number(cfg.duplicate_radius_meters),
        auto_escalate: cfg.auto_escalate,
        is_active: cfg.is_active,
      });
      setMessage(`Saved SLA policy for ${cfg.priority_level}.`);
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleRunEscalation = async () => {
    setError("");
    setMessage("");
    try {
      const res = await complaintsApi.runSlaCheck();
      setMessage(
        `Escalation scan complete: checked=${res.checked}, overdue=${res.overdue_count}, new_escalations=${res.escalations_created}, notifications=${res.notifications_sent}.`
      );
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <AppLayout
      title="SLA Policies & Duplicate Detection Radius"
      subtitle="Configure resolution deadlines per priority tier, auto-escalation rules, and Haversine matching radius"
    >
      <div className="mb-4 flex justify-end">
        <button
          type="button"
          onClick={handleRunEscalation}
          className="inline-flex items-center gap-2 rounded-lg bg-civic-navy px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <Clock className="h-4 w-4" />
          Execute Overdue Escalation Check Now
        </button>
      </div>

      <ErrorBanner message={error} onRetry={load} />
      {message && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {message}
        </div>
      )}

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {configs.map((cfg) => (
            <div
              key={cfg.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between">
                <PriorityBadge level={cfg.priority_level} />
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={cfg.auto_escalate}
                    onChange={(e) =>
                      handleFieldChange(cfg.id, "auto_escalate", e.target.checked)
                    }
                  />
                  Auto-Escalate Overdue
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500">
                    SLA Hours
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={cfg.resolution_hours}
                    onChange={(e) =>
                      handleFieldChange(cfg.id, "resolution_hours", e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500">
                    Warn %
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
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500">
                    Dup Radius (m)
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
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleSave(cfg)}
                className="w-full rounded-lg border border-civic-blue bg-blue-50 px-4 py-2 text-xs font-semibold text-civic-blue hover:bg-blue-100"
              >
                Save {cfg.priority_level} Policy
              </button>
            </div>
          ))}
        </div>
      )}
    </AppLayout>
  );
}
