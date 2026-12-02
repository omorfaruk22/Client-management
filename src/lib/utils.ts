export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export const CURRENCIES = [
  { code: "BDT", symbol: "৳", label: "Bangladeshi Taka" },
  { code: "USD", symbol: "$", label: "US Dollar" },
  { code: "EUR", symbol: "€", label: "Euro" },
  { code: "GBP", symbol: "£", label: "British Pound" },
  { code: "INR", symbol: "₹", label: "Indian Rupee" },
] as const;

export function formatMoney(cents: number, currency = "BDT") {
  const value = (cents ?? 0) / 100;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: value % 1 === 0 ? 0 : 2,
      minimumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(0)}`;
  }
}

export function formatCompactMoney(cents: number, currency = "BDT") {
  const value = Math.abs(cents / 100);
  const sign = cents < 0 ? "-" : "";
  const symbol = CURRENCIES.find((c) => c.code === currency)?.symbol ?? "";
  if (value >= 10_000_000) return `${sign}${symbol}${(value / 10_000_000).toFixed(1)}Cr`;
  if (value >= 100_000) return `${sign}${symbol}${(value / 100_000).toFixed(1)}L`;
  if (value >= 1_000) return `${sign}${symbol}${(value / 1_000).toFixed(1)}k`;
  return `${sign}${symbol}${value.toFixed(0)}`;
}

/** Parses a money input (e.g. "1500.50") into integer cents. */
export function toCents(input: FormDataEntryValue | null | undefined) {
  const raw = String(input ?? "").replace(/[^0-9.-]/g, "");
  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100);
}

export function centsToInput(cents: number) {
  return (cents / 100).toFixed(2);
}

export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatDateShort(value: string | Date | null | undefined) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

export function relativeTime(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  const diff = Date.now() - date.getTime();
  const minutes = Math.round(diff / 60000);
  if (Math.abs(minutes) < 1) return "just now";
  if (Math.abs(minutes) < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) return `${days}d ago`;
  return formatDate(date);
}

export function daysUntil(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - start.getTime()) / 86_400_000);
}

export function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysISO(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/* ---- Status metadata (labels + colors) ---- */

export type Tone = {
  label: string;
  className: string;
  dot: string;
};

export const clientStatus: Record<string, Tone> = {
  lead: {
    label: "Lead",
    className: "bg-amber-50 text-amber-700 ring-amber-200",
    dot: "bg-amber-500",
  },
  active: {
    label: "Active",
    className: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    dot: "bg-emerald-500",
  },
  inactive: {
    label: "Inactive",
    className: "bg-slate-100 text-slate-600 ring-slate-200",
    dot: "bg-slate-400",
  },
  archived: {
    label: "Archived",
    className: "bg-slate-100 text-slate-500 ring-slate-200",
    dot: "bg-slate-300",
  },
};

export const projectStatus: Record<string, Tone> = {
  planning: {
    label: "Planning",
    className: "bg-sky-50 text-sky-700 ring-sky-200",
    dot: "bg-sky-500",
  },
  in_progress: {
    label: "In progress",
    className: "bg-indigo-50 text-indigo-700 ring-indigo-200",
    dot: "bg-indigo-500",
  },
  review: {
    label: "In review",
    className: "bg-violet-50 text-violet-700 ring-violet-200",
    dot: "bg-violet-500",
  },
  completed: {
    label: "Completed",
    className: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    dot: "bg-emerald-500",
  },
  on_hold: {
    label: "On hold",
    className: "bg-amber-50 text-amber-700 ring-amber-200",
    dot: "bg-amber-500",
  },
};

export const taskStatus: Record<string, Tone> = {
  todo: {
    label: "To do",
    className: "bg-slate-100 text-slate-600 ring-slate-200",
    dot: "bg-slate-400",
  },
  in_progress: {
    label: "In progress",
    className: "bg-indigo-50 text-indigo-700 ring-indigo-200",
    dot: "bg-indigo-500",
  },
  done: {
    label: "Done",
    className: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    dot: "bg-emerald-500",
  },
};

export const taskPriority: Record<string, Tone> = {
  low: {
    label: "Low",
    className: "bg-slate-100 text-slate-600 ring-slate-200",
    dot: "bg-slate-400",
  },
  medium: {
    label: "Medium",
    className: "bg-amber-50 text-amber-700 ring-amber-200",
    dot: "bg-amber-500",
  },
  high: {
    label: "High",
    className: "bg-rose-50 text-rose-700 ring-rose-200",
    dot: "bg-rose-500",
  },
};

export const invoiceStatus: Record<string, Tone> = {
  draft: {
    label: "Draft",
    className: "bg-slate-100 text-slate-600 ring-slate-200",
    dot: "bg-slate-400",
  },
  sent: {
    label: "Sent",
    className: "bg-sky-50 text-sky-700 ring-sky-200",
    dot: "bg-sky-500",
  },
  paid: {
    label: "Paid",
    className: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    dot: "bg-emerald-500",
  },
  overdue: {
    label: "Overdue",
    className: "bg-rose-50 text-rose-700 ring-rose-200",
    dot: "bg-rose-500",
  },
  void: {
    label: "Void",
    className: "bg-slate-100 text-slate-500 ring-slate-200",
    dot: "bg-slate-300",
  },
};

export function statusTone(map: Record<string, Tone>, key: string): Tone {
  return (
    map[key] ?? {
      label: key,
      className: "bg-slate-100 text-slate-600 ring-slate-200",
      dot: "bg-slate-400",
    }
  );
}

export const leadStatusTone: Record<string, Tone> = {
  new: { label: "New", className: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
  contacted: { label: "Contacted", className: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500" },
  qualified: { label: "Qualified", className: "bg-brand-50 text-brand-700 ring-brand-200", dot: "bg-brand-500" },
  proposal: { label: "Proposal sent", className: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500" },
  negotiation: { label: "Negotiation", className: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
  converted: { label: "Converted", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  lost: { label: "Lost", className: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
};

export const dealStageTone: Record<string, Tone> = {
  prospecting: { label: "Prospecting", className: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
  qualification: { label: "Qualification", className: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500" },
  needs_analysis: { label: "Needs analysis", className: "bg-cyan-50 text-cyan-700 ring-cyan-200", dot: "bg-cyan-500" },
  proposal: { label: "Proposal", className: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500" },
  negotiation: { label: "Negotiation", className: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
  won: { label: "Won", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  lost: { label: "Lost", className: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
};
