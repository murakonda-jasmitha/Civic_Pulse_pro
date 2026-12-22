import React from "react";
import { PRIORITY_META, STATUS_META } from "../utils/formatters";

export function PriorityBadge({ level, score, overridden = false }) {
  const meta = PRIORITY_META[level] || PRIORITY_META.MEDIUM;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.bg} ${meta.text} ${meta.border}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: meta.dot }}
      />
      {meta.label}
      {typeof score === "number" && (
        <span className="font-mono opacity-80">({score.toFixed(0)})</span>
      )}
      {overridden && <span className="text-[10px] uppercase opacity-75">· Override</span>}
    </span>
  );
}

export function StatusBadge({ status }) {
  const meta = STATUS_META[status] || {
    label: status,
    bg: "bg-slate-100",
    text: "text-slate-700",
    border: "border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium ${meta.bg} ${meta.text} ${meta.border}`}
    >
      {meta.label}
    </span>
  );
}

export function OverdueBadge({ isOverdue }) {
  if (!isOverdue) return null;
  return (
    <span className="inline-flex items-center rounded-md border border-red-300 bg-red-600 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">
      SLA Overdue
    </span>
  );
}
