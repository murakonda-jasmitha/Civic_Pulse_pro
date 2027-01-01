import React from "react";
import { CircleNotch } from "@phosphor-icons/react";

const VARIANT_CLASSES = {
  primary:
    "bg-civic-navy text-white border border-civic-navy hover:bg-civic-ink shadow-card",
  accent:
    "bg-civic-blue text-white border border-civic-blue hover:bg-civic-blueHover shadow-card",
  secondary:
    "bg-white text-slate-800 border border-slate-200 hover:bg-slate-50 shadow-card",
  ghost:
    "bg-transparent text-slate-700 border border-transparent hover:bg-slate-100",
  danger:
    "bg-red-600 text-white border border-red-600 hover:bg-red-700 shadow-card",
};

const SIZE_CLASSES = {
  xs: "px-2 py-1 rounded button-xsm gap-1",
  sm: "px-3 py-2 rounded-lg button-sm gap-2",
  md: "px-3 py-2 rounded-lg button-md gap-2",
  lg: "px-4 py-3 rounded-xl button-lg gap-2",
};

export function Button({
  children,
  variant = "primary",
  size = "md",
  type = "button",
  loading = false,
  disabled = false,
  icon: Icon = null,
  iconRight: IconRight = null,
  className = "",
  ...props
}) {
  const variantCls = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary;
  const sizeCls = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center transition duration-hover ease-civic active:scale-[0.98] civic-focus disabled:cursor-not-allowed disabled:opacity-50 ${variantCls} ${sizeCls} ${className}`}
      {...props}
    >
      {loading ? (
        <CircleNotch className="h-4 w-4 animate-spin shrink-0" weight="bold" />
      ) : (
        Icon && <Icon className="h-4 w-4 shrink-0" weight="bold" />
      )}
      <span>{children}</span>
      {!loading && IconRight && (
        <IconRight className="h-4 w-4 shrink-0" weight="bold" />
      )}
    </button>
  );
}
