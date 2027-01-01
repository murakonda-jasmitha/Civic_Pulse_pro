import React from "react";

const PADDING_MAP = {
  none: "p-0",
  sm: "p-3",
  md: "p-4",
  lg: "p-6",
};

export function Card({
  children,
  padding = "md",
  interactive = false,
  className = "",
  ...props
}) {
  const padCls = PADDING_MAP[padding] || PADDING_MAP.md;
  const interactiveCls = interactive
    ? "transition duration-hover ease-civic hover:border-civic-blue hover:shadow-elevated"
    : "";

  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-white shadow-card ${padCls} ${interactiveCls} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, className = "" }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        {title && <h2 className="title-2 text-slate-900">{title}</h2>}
        {subtitle && <p className="caption-2 mt-1 text-slate-500">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
