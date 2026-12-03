/**
 * Recurring invoices — the retainer engine.
 *
 * Pure scheduling maths so it can be unit tested without a store: how often a
 * schedule fires, which issue dates are owed "today", and how the next date is
 * computed. The runner in `src/lib/repo.ts` only writes what these functions
 * decide, which keeps a missed cron run harmless — it simply catches up.
 *
 * Dates are plain `YYYY-MM-DD` strings (UTC calendar days). ISO date strings
 * sort lexicographically, so comparisons stay string comparisons.
 */

export const RECURRING_INTERVALS = [
  { key: "weekly", label: "Every week", months: 0, days: 7 },
  { key: "monthly", label: "Every month", months: 1, days: 0 },
  { key: "quarterly", label: "Every quarter", months: 3, days: 0 },
  { key: "yearly", label: "Every year", months: 12, days: 0 },
] as const;

export type RecurringInterval = (typeof RECURRING_INTERVALS)[number]["key"];

export const RECURRING_STATUSES = ["active", "paused", "finished"] as const;
export type RecurringStatus = (typeof RECURRING_STATUSES)[number];

export const MAX_DUE_PER_RUN = 12;
export const MAX_DUE_IN_DAYS = 90;

export type RecurringItem = {
  description: string;
  quantity: number;
  unitPriceCents: number;
};

export type RecurringSchedule = {
  id: string;
  userId: string;
  clientId: string;
  projectId: string | null;
  /** Human label, e.g. "Monthly retainer — Shohoj Foods". */
  name: string;
  interval: RecurringInterval;
  /** First invoice date; also the anchor day-of-month for monthly+ intervals. */
  startDate: string;
  /** The next issue date that has not been invoiced yet. */
  nextRunDate: string;
  dueInDays: number;
  items: RecurringItem[];
  taxRate: number;
  notes: string | null;
  /** Email the invoice as soon as it is generated (needs a provider + address). */
  emailClient: boolean;
  status: RecurringStatus;
  occurrences: number;
  /** Optional stop after N invoices; null means "until paused". */
  maxOccurrences: number | null;
  lastRunAt: string | null;
  lastInvoiceId: string | null;
  createdAt: string;
  updatedAt: string;
};

export const isInterval = (value: string): value is RecurringInterval =>
  RECURRING_INTERVALS.some((interval) => interval.key === value);

export function intervalLabel(interval: RecurringInterval): string {
  return RECURRING_INTERVALS.find((item) => item.key === interval)?.label ?? interval;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isISODate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const pad = (value: number) => String(value).padStart(2, "0");
const parts = (iso: string) => iso.split("-").map(Number) as [number, number, number];

export function addDays(dateISO: string, days: number): string {
  const [year, month, day] = parts(dateISO);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function lastDayOfMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/**
 * Next issue date after `fromISO`, preserving the anchor day from `startDate`.
 *
 * Monthly retainers anchored on the 31st must stay on month ends:
 * 31 Jan → 28 Feb → 31 Mar (not 28 Mar, which is what naive addition gives).
 */
export function advanceScheduleDate(
  schedule: Pick<RecurringSchedule, "startDate" | "interval">,
  fromISO: string,
): string {
  const definition = RECURRING_INTERVALS.find((item) => item.key === schedule.interval);
  if (!definition) return addDays(fromISO, 7);
  if (definition.months === 0) return addDays(fromISO, definition.days);

  const anchorDay = parts(schedule.startDate)[2];
  const [year, month] = parts(fromISO);
  const totalMonths = month - 1 + definition.months;
  const targetYear = year + Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  // Anchor on the schedule's own day-of-month so 31 Jan → 28 Feb → 31 Mar.
  const targetDay = Math.min(anchorDay, lastDayOfMonth(targetYear, targetMonth));

  return `${targetYear}-${pad(targetMonth + 1)}-${pad(targetDay)}`;
}

/** Due date for an invoice issued on `issueISO`. */
export function invoiceDueDate(issueISO: string, dueInDays: number): string {
  return addDays(issueISO, Math.max(0, Math.min(MAX_DUE_IN_DAYS, Math.round(dueInDays))));
}

/**
 * Issue dates owed as of `todayISO`, oldest first. Bounded so a schedule that
 * was overdue for years cannot flood the database in one run.
 */
export function dueIssueDates(
  schedule: Pick<
    RecurringSchedule,
    "startDate" | "interval" | "nextRunDate" | "occurrences" | "maxOccurrences" | "status"
  >,
  todayISO: string,
  limit = MAX_DUE_PER_RUN,
): string[] {
  if (schedule.status !== "active") return [];
  const dates: string[] = [];
  let cursor = schedule.nextRunDate;

  while (cursor <= todayISO && dates.length < limit) {
    if (
      schedule.maxOccurrences !== null &&
      schedule.occurrences + dates.length >= schedule.maxOccurrences
    ) {
      break;
    }
    dates.push(cursor);
    cursor = advanceScheduleDate(schedule, cursor);
  }
  return dates;
}

/** First issue date for a brand-new schedule: today if the start is past. */
export function initialNextRun(startDate: string, todayISO: string): string {
  return startDate < todayISO ? todayISO : startDate;
}

export type ScheduleInput = {
  name?: string;
  clientId?: string;
  projectId?: string | null;
  interval?: string;
  startDate?: string;
  dueInDays?: number | string | null;
  items?: Array<{ description?: string; quantity?: number | string; unitPriceCents?: number | string }>;
  taxRate?: number | string | null;
  notes?: string | null;
  emailClient?: boolean;
  maxOccurrences?: number | string | null;
};

export type ScheduleResult =
  | {
      ok: true;
      value: {
        name: string;
        clientId: string;
        projectId: string | null;
        interval: RecurringInterval;
        startDate: string;
        dueInDays: number;
        items: RecurringItem[];
        taxRate: number;
        notes: string | null;
        emailClient: boolean;
        maxOccurrences: number | null;
      };
    }
  | { ok: false; error: string };

const positiveInt = (value: unknown, fallback: number) => {
  const parsed = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(parsed) ? Math.round(parsed) : fallback;
};

/** Validates a schedule coming from a form or the API. */
export function validateSchedule(input: ScheduleInput): ScheduleResult {
  const name = String(input.name ?? "").trim();
  if (name.length < 2) return { ok: false, error: "name" };

  const clientId = String(input.clientId ?? "").trim();
  if (!clientId) return { ok: false, error: "client" };

  const interval = String(input.interval ?? "");
  if (!isInterval(interval)) return { ok: false, error: "interval" };

  const startDate = String(input.startDate ?? "");
  if (!isISODate(startDate)) return { ok: false, error: "date" };

  const dueInDays = Math.max(0, Math.min(MAX_DUE_IN_DAYS, positiveInt(input.dueInDays, 14)));

  const items: RecurringItem[] = (input.items ?? [])
    .map((item) => ({
      description: String(item.description ?? "").trim().slice(0, 200),
      quantity: Math.max(0, Number.parseFloat(String(item.quantity ?? "1")) || 0),
      unitPriceCents: Math.max(0, Math.round(Number(item.unitPriceCents ?? 0) || 0)),
    }))
    .filter((item) => item.description.length > 0);

  if (items.length === 0) return { ok: false, error: "items" };
  if (items.some((item) => item.quantity <= 0)) return { ok: false, error: "quantity" };

  const taxRate = Math.max(0, Math.min(100, Number.parseFloat(String(input.taxRate ?? 0)) || 0));
  const maxOccurrencesRaw = input.maxOccurrences;
  const maxOccurrences =
    maxOccurrencesRaw === null || maxOccurrencesRaw === undefined || maxOccurrencesRaw === ""
      ? null
      : Math.max(1, positiveInt(maxOccurrencesRaw, 0)) || null;

  const projectId = String(input.projectId ?? "").trim();
  const notes = String(input.notes ?? "").trim().slice(0, 2000);

  return {
    ok: true,
    value: {
      name: name.slice(0, 80),
      clientId,
      projectId: projectId.length ? projectId : null,
      interval,
      startDate,
      dueInDays,
      items,
      taxRate,
      notes: notes.length ? notes : null,
      emailClient: Boolean(input.emailClient),
      maxOccurrences,
    },
  };
}

/** Invoice fields produced by one occurrence — the runner adds number/custom. */
export function buildInvoiceDraft(
  schedule: Pick<
    RecurringSchedule,
    "clientId" | "projectId" | "items" | "taxRate" | "notes" | "dueInDays"
  >,
  issueDate: string,
) {
  return {
    clientId: schedule.clientId,
    projectId: schedule.projectId,
    issueDate,
    dueDate: invoiceDueDate(issueDate, schedule.dueInDays),
    taxRate: schedule.taxRate,
    notes: schedule.notes,
    items: schedule.items.map((item) => ({ ...item })),
  };
}

/** "Monthly · next 1 Jan 2027 · 3 sent" — one line for tables. */
export function scheduleSummary(schedule: RecurringSchedule): string {
  const parts: string[] = [intervalLabel(schedule.interval)];
  if (schedule.status === "active") parts.push(`next ${schedule.nextRunDate}`);
  else parts.push(schedule.status === "paused" ? "paused" : "finished");
  if (schedule.occurrences > 0) parts.push(`${schedule.occurrences} sent`);
  if (schedule.maxOccurrences !== null) {
    parts.push(`limit ${schedule.maxOccurrences}`);
  }
  return parts.join(" · ");
}

/** Sum of one occurrence in minor units, before tax. */
export function scheduleSubtotalCents(items: RecurringItem[]): number {
  return items.reduce(
    (sum, item) => sum + Math.round(item.quantity * item.unitPriceCents),
    0,
  );
}
