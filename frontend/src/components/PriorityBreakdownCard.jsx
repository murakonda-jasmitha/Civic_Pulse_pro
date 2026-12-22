import React from "react";
import { Info } from "lucide-react";
import { PriorityBadge } from "./StatusBadge";

export function PriorityBreakdownCard({ complaint }) {
  const explanation = complaint?.priority_explanation || {};
  const factors = explanation.factors || [];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Explainable Priority Engine Breakdown
          </h3>
          <p className="text-xs text-slate-500">
            Weighted 5-factor civic impact triage model
          </p>
        </div>
        <PriorityBadge
          level={complaint.effective_priority_level}
          score={complaint.priority_score}
          overridden={complaint.is_priority_overridden}
        />
      </div>

      {complaint.is_priority_overridden && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <strong>Admin Override Active ({complaint.override_priority_level}):</strong>{" "}
          {complaint.override_reason}
        </div>
      )}

      <div className="mt-4 space-y-3">
        {factors.map((f) => (
          <div key={f.key} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-800">
                {f.label}{" "}
                <span className="text-slate-400">
                  ({Math.round(f.weight * 100)}% weight)
                </span>
              </span>
              <span className="font-mono font-semibold text-slate-900">
                {Number(f.score).toFixed(0)}/100 → +{Number(f.weighted_contribution).toFixed(1)}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-civic-blue transition-all"
                style={{ width: `${Math.min(100, Math.max(0, f.score))}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500">{f.reason}</p>
          </div>
        ))}
      </div>

      {explanation.summary && (
        <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
          {explanation.summary}
        </p>
      )}

      <div className="mt-3 flex items-start gap-2 text-[11px] text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
        <span>
          {explanation.disclaimer ||
            "Heuristic decision-support score computed from weighted operational factors; not a certified physical hazard prediction."}
        </span>
      </div>
    </div>
  );
}
