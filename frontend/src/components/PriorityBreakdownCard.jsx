import React from "react";
import { motion } from "framer-motion";
import { Info } from "@phosphor-icons/react";
import { PriorityBadge } from "./StatusBadge";
import { CIVIC_EASE, DURATION_LAYOUT } from "../utils/motion";

export function PriorityBreakdownCard({ complaint }) {
  const explanation = complaint?.priority_explanation || {};
  const factors = explanation.factors || [];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
        <div>
          <h3 className="title-3 text-slate-900">
            Explainable Priority Engine Breakdown
          </h3>
          <p className="caption-5 mt-0.5 text-slate-500">
            Weighted 5 factor civic impact triage model
          </p>
        </div>
        <PriorityBadge
          level={complaint.effective_priority_level}
          score={complaint.priority_score}
          overridden={complaint.is_priority_overridden}
        />
      </div>

      {complaint.is_priority_overridden && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 caption-4 text-amber-900">
          <strong>Admin Override Active ({complaint.override_priority_level}):</strong>{" "}
          {complaint.override_reason}
        </div>
      )}

      <div className="space-y-3">
        {factors.map((f, index) => {
          const pct = Math.min(100, Math.max(0, Number(f.score) || 0)) / 100;
          return (
            <div key={f.key} className="space-y-1">
              <div className="flex items-center justify-between caption-4">
                <span className="text-slate-800">
                  {f.label}{" "}
                  <span className="text-slate-400">
                    ({Math.round(f.weight * 100)}% weight)
                  </span>
                </span>
                <span className="font-mono font-semibold text-slate-900">
                  {Number(f.score).toFixed(0)}/100 (+{Number(f.weighted_contribution).toFixed(1)})
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: pct }}
                  transition={{
                    duration: DURATION_LAYOUT,
                    delay: index * 0.06,
                    ease: CIVIC_EASE,
                  }}
                  style={{ transformOrigin: "left" }}
                  className="h-full w-full rounded-full bg-civic-blue"
                />
              </div>
              <p className="caption-5 text-slate-500">{f.reason}</p>
            </div>
          );
        })}
      </div>

      {explanation.summary && (
        <p className="mt-4 rounded-lg bg-civic-subtle p-3 caption-2 text-slate-700">
          {explanation.summary}
        </p>
      )}

      <div className="mt-3 flex items-start gap-2 caption-5 text-slate-500">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" weight="fill" />
        <span>
          {explanation.disclaimer ||
            "Heuristic decision support score computed from weighted operational factors; not a certified physical hazard prediction."}
        </span>
      </div>
    </div>
  );
}
