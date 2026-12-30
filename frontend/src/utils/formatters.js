export const PRIORITY_META = {
  CRITICAL: {
    label: "Critical",
    bg: "bg-red-50",
    text: "text-red-700",
    border: "border-red-200",
    dot: "#DC2626",
  },
  HIGH: {
    label: "High",
    bg: "bg-orange-50",
    text: "text-orange-700",
    border: "border-orange-200",
    dot: "#EA580C",
  },
  MEDIUM: {
    label: "Medium",
    bg: "bg-amber-50",
    text: "text-amber-700",
    border: "border-amber-200",
    dot: "#D97706",
  },
  LOW: {
    label: "Low",
    bg: "bg-slate-100",
    text: "text-slate-700",
    border: "border-slate-200",
    dot: "#64748B",
  },
};

export const STATUS_META = {
  REPORTED: {
    label: "Reported",
    bg: "bg-slate-100",
    text: "text-slate-700",
    border: "border-slate-200",
  },
  UNDER_REVIEW: {
    label: "Under Review",
    bg: "bg-blue-50",
    text: "text-blue-700",
    border: "border-blue-200",
  },
  ASSIGNED: {
    label: "Assigned",
    bg: "bg-indigo-50",
    text: "text-indigo-700",
    border: "border-indigo-200",
  },
  IN_PROGRESS: {
    label: "In Progress",
    bg: "bg-amber-50",
    text: "text-amber-700",
    border: "border-amber-200",
  },
  RESOLVED_PENDING_CONFIRMATION: {
    label: "Awaiting Citizen Confirmation",
    bg: "bg-teal-50",
    text: "text-teal-700",
    border: "border-teal-200",
  },
  CLOSED: {
    label: "Closed",
    bg: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-200",
  },
  REOPENED: {
    label: "Reopened",
    bg: "bg-rose-50",
    text: "text-rose-700",
    border: "border-rose-200",
  },
};

export function formatDateTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function formatRelativeDeadline(slaDeadline, status) {
  if (!slaDeadline) return "No SLA set";
  if (status === "CLOSED") return "Closed";
  if (status === "RESOLVED_PENDING_CONFIRMATION") return "Resolved (awaiting citizen)";
  const diffMs = new Date(slaDeadline).getTime() - Date.now();
  const absHours = Math.abs(diffMs) / 3600000;
  if (diffMs < 0) {
    return absHours >= 24
      ? `Overdue by ${(absHours / 24).toFixed(1)}d`
      : `Overdue by ${absHours.toFixed(1)}h`;
  }
  return absHours >= 24
    ? `${(absHours / 24).toFixed(1)}d left`
    : `${absHours.toFixed(1)}h left`;
}

export function resolveMediaUrl(path) {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const base = import.meta.env.VITE_MEDIA_BASE_URL || "";
  if (path.startsWith("/")) return `${base}${path}`;
  return `${base}/media/${path}`;
}

export function getHomeRouteForRole(role) {
  if (role === "ADMIN") return "/admin/dashboard";
  if (role === "AUTHORITY") return "/authority/dashboard";
  if (role === "WORKER") return "/worker/dashboard";
  return "/citizen/dashboard";
}

export function formatINR(value) {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return "₹0.00";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export const FINANCE_STATUS_META = {
  INITIATED: "bg-slate-100 text-slate-700 border-slate-200",
  PENDING_VERIFICATION: "bg-amber-50 text-amber-700 border-amber-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  PENDING_APPROVAL: "bg-amber-50 text-amber-700 border-amber-200",
  APPROVED: "bg-blue-50 text-blue-700 border-blue-200",
  PROCESSING: "bg-indigo-50 text-indigo-700 border-indigo-200",
  SUCCESS: "bg-emerald-50 text-emerald-700 border-emerald-200",
  SUCCESSFUL: "bg-emerald-50 text-emerald-700 border-emerald-200",
  EXECUTED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  FAILED: "bg-red-50 text-red-700 border-red-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
  REFUNDED: "bg-purple-50 text-purple-700 border-purple-200",
  REVERSED: "bg-orange-50 text-orange-700 border-orange-200",
  CANCELLED: "bg-slate-100 text-slate-500 border-slate-200",
};
