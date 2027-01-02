import React from "react";
import { ArrowClockwise, Tray, WarningCircle } from "@phosphor-icons/react";
import { StatCardSkeleton, TableSkeleton } from "./ui/Skeleton";

export function LoadingSpinner({ label = "Loading view", variant = "dashboard" }) {
  return (
    <div className="space-y-6" role="status" aria-label={label}>
      {variant !== "table" && <StatCardSkeleton count={4} />}
      <TableSkeleton rows={4} columns={4} />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-900"
    >
      <div className="flex items-start gap-3">
        <div className="rounded-lg border border-red-200 bg-white p-2 text-red-600 shrink-0">
          <WarningCircle className="h-4 w-4" weight="fill" />
        </div>
        <div>
          <p className="body-4 text-red-900">Unable to complete request</p>
          <p className="caption-2 mt-0.5 text-red-800">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-white px-3 py-2 button-xsm text-red-700 transition duration-hover ease-civic hover:bg-red-100 active:scale-[0.98] civic-focus"
        >
          <ArrowClockwise className="h-3.5 w-3.5" weight="bold" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title = "No records found",
  description,
  action,
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center shadow-card">
      <div className="rounded-xl border border-slate-200 bg-civic-subtle p-3 text-slate-500">
        <Tray className="h-6 w-6" weight="duotone" />
      </div>
      <h3 className="title-3 mt-4 text-slate-900">{title}</h3>
      {description && (
        <p className="caption-2 mt-2 max-w-md text-slate-500">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
