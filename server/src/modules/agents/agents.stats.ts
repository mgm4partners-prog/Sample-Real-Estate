/**
 * Pure helpers for agent dashboard statistics (no I/O).
 */

const DAY_MS = 86_400_000;

/** `YYYY-MM-DD` for the UTC calendar day containing `date`. */
export function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Midnight UTC at the start of the day `daysBack` days before `now`'s day. */
export function startOfUtcDay(now: Date, daysBack = 0): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysBack));
}

/**
 * Expands sparse per-day counts into a dense series of `days` entries ending
 * on `now`'s UTC day (inclusive), oldest first. Missing days are zero.
 */
export function fillDailySeries(
  rows: ReadonlyArray<{ day: string; views: number | bigint }>,
  days: number,
  now: Date = new Date(),
): Array<{ date: string; views: number }> {
  const byDay = new Map(rows.map((r) => [r.day, Number(r.views)]));
  const start = startOfUtcDay(now, days - 1).getTime();
  const out: Array<{ date: string; views: number }> = [];
  for (let i = 0; i < days; i++) {
    const date = utcDay(new Date(start + i * DAY_MS));
    out.push({ date, views: byDay.get(date) ?? 0 });
  }
  return out;
}

/** Recomputed average rating, rounded to 2 decimals (0 when there are no reviews). */
export function averageRating(sum: number, count: number): number {
  if (count <= 0) return 0;
  return Math.round((sum / count) * 100) / 100;
}

/** Start of the current UTC calendar year. */
export function startOfUtcYear(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
}
