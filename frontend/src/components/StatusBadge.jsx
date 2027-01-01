import React from "react";
import { PRIORITY_META, STATUS_META } from "../utils/formatters";

export function PriorityBadge({ level, score, overridden = false }) {
  const meta = PRIORITY_META[level] || PRIORITY_META.MEDIUM;
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 caption-3 ${meta.bg} ${meta.text} ${meta.border}`}
    >
      <span
        className="h-2 w-2 rounded-full shrink-0"
        style={{ backgroundColor: meta.dot }}
      />
      <span>{meta.label}</span>
      {typeof score === "number" && (
        <span className="font-mono opacity-80">({score.toFixed(0)})</span>
      )}
      {overridden && <span className="caption-4 uppercase opacity-80">Override</span>}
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
      className={`inline-flex items-center rounded-lg border px-2 py-1 caption-4 ${meta.bg} ${meta.text} ${meta.border}`}
    >
      {meta.label}
    </span>
  );
}

export function OverdueBadge({ isOverdue }) {
  if (!isOverdue) return null;
  return (
    <span className="inline-flex items-center rounded-lg border border-red-300 bg-red-600 px-2 py-1 caption-3 uppercase tracking-wide text-white">
      SLA Overdue
    </span>
  );
}
