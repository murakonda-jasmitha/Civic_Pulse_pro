import React from "react";

const TONE_CLASSES = {
  blue: "bg-blue-50 text-civic-blue border-blue-200",
  navy: "bg-slate-100 text-civic-navy border-slate-200",
  green: "bg-emerald-50 text-emerald-700 border-emerald-200",
  orange: "bg-orange-50 text-orange-700 border-orange-200",
  red: "bg-red-50 text-red-700 border-red-200",
};

export function StatCard({ title, value, subtitle, icon: Icon, tone = "blue" }) {
  const iconStyle = TONE_CLASSES[tone] || TONE_CLASSES.blue;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card transition duration-hover ease-civic hover:shadow-elevated">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="caption-3 uppercase tracking-wider text-slate-500">
            {title}
          </p>
          <p className="heading-5 mt-2 font-mono tabular-nums text-slate-900">
            {value}
          </p>
          {subtitle && (
            <p className="caption-5 mt-1 text-slate-500">{subtitle}</p>
          )}
        </div>
        {Icon && (
          <div className={`rounded-lg border p-2 shrink-0 ${iconStyle}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </div>
  );
}
