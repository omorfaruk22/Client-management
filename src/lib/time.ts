/**
 * Time-tracking maths.
 *
 * Durations are stored as integer seconds and money stays in integer minor units
 * everywhere, so a rate change never introduces floating-point drift in totals.
 */

export const SECONDS_PER_HOUR = 3600;

/** Elapsed seconds between two ISO timestamps; never negative. */
export function secondsBetween(startIso: string, endIso: string | null = null): number {
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.max(0, Math.floor((end - start) / 1000));
}

/** Human "2h 05m" / "48m" / "12s" label. */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / SECONDS_PER_HOUR);
  const minutes = Math.floor((total % SECONDS_PER_HOUR) / 60);
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${total}s`;
}

export function hoursLabel(seconds: number): string {
  return (Math.max(0, seconds) / SECONDS_PER_HOUR).toFixed(2);
}

/**
 * billable amount = seconds × hourly rate / 3600, rounded to the nearest minor
 * unit. Done in integers so 1h 30m at 1,000.00 never becomes 1499.99.
 */
export function billableAmountCents(durationSeconds: number, hourlyRateCents: number): number {
  const seconds = Math.max(0, Math.floor(durationSeconds));
  const rate = Math.max(0, Math.floor(hourlyRateCents));
  return Math.round((seconds * rate) / SECONDS_PER_HOUR);
}

/** "1h 30m" style form input → seconds. Returns null for invalid input. */
export function parseDurationInput(hours: string | number, minutes: string | number): number | null {
  const h = Number(hours || 0);
  const m = Number(minutes || 0);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  if (h < 0 || m < 0) return null;
  if (h > 24 * 31 || m > 59) return null;
  const seconds = Math.round(h * SECONDS_PER_HOUR + m * 60);
  return seconds > 0 ? seconds : null;
}

/**
 * Monday-based week containing `reference`, as UTC ISO strings. The workspace
 * stores UTC; the UI renders Asia/Dhaka labels.
 */
export function weekRange(reference: Date = new Date()): { start: string; end: string } {
  const day = reference.getUTCDay(); // 0 = Sunday
  const offset = (day + 6) % 7; // days since Monday
  const start = new Date(
    Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth(), reference.getUTCDate() - offset),
  );
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  return { start: start.toISOString(), end: end.toISOString() };
}

/** Sums entries, splitting billable from non-billable work. */
export function timeTotals(
  entries: Array<{
    durationSeconds: number;
    billable?: boolean;
    amountCents?: number;
    projectId?: string | null;
  }>,
) {
  let totalSeconds = 0;
  let billableSeconds = 0;
  let billableCents = 0;
  const byProject = new Map<string, { seconds: number; cents: number }>();

  for (const entry of entries) {
    const seconds = Math.max(0, Math.floor(entry.durationSeconds ?? 0));
    totalSeconds += seconds;
    if (entry.billable) {
      billableSeconds += seconds;
      billableCents += Math.max(0, Math.floor(entry.amountCents ?? 0));
    }
    const key = entry.projectId ?? "none";
    const bucket = byProject.get(key) ?? { seconds: 0, cents: 0 };
    bucket.seconds += seconds;
    if (entry.billable) bucket.cents += Math.max(0, Math.floor(entry.amountCents ?? 0));
    byProject.set(key, bucket);
  }

  return { totalSeconds, billableSeconds, billableCents, byProject };
}
