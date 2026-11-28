// Pure week-calendar math used by the appointments calendar and the notification grouping.
// All functions work in the local time zone and never mutate their inputs.

export type WeekStartsOn = 0 | 1; // 0 = Sunday, 1 = Monday

export const MINUTES_PER_DAY = 24 * 60;

type DateLike = Date | string | number;

/** Parse a Date, ISO string or epoch ms; invalid input yields null. */
export function toDate(input: DateLike): Date | null {
  const d = input instanceof Date ? new Date(input.getTime()) : new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Local midnight of the given day. */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Add whole calendar days (DST-safe: uses calendar fields, not milliseconds). */
export function addDays(date: Date, days: number): Date {
  const d = new Date(date.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

/** Local midnight of the first day of the week containing `date`. */
export function startOfWeek(date: Date, weekStartsOn: WeekStartsOn = 0): Date {
  const day = startOfDay(date);
  const diff = (day.getDay() - weekStartsOn + 7) % 7;
  return addDays(day, -diff);
}

/** Exclusive end of the week: local midnight of the first day of the following week. */
export function endOfWeek(date: Date, weekStartsOn: WeekStartsOn = 0): Date {
  return addDays(startOfWeek(date, weekStartsOn), 7);
}

/** The seven days (local midnights) of the week containing `date`. */
export function getWeekDays(date: Date, weekStartsOn: WeekStartsOn = 0): Date[] {
  const start = startOfWeek(date, weekStartsOn);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Move a week anchor forward/backward by whole weeks. */
export function shiftWeek(weekStart: Date, weeks: number): Date {
  return addDays(weekStart, weeks * 7);
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** True when `date` falls in [weekStart, weekStart + 7 days). */
export function isInWeek(date: Date, weekStart: Date): boolean {
  const start = startOfDay(weekStart);
  const end = addDays(start, 7);
  return date.getTime() >= start.getTime() && date.getTime() < end.getTime();
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Local "YYYY-MM-DD" key (not UTC: an evening event stays on its local day). */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Parse a "YYYY-MM-DD" key back into a local midnight Date. */
export function fromDateKey(key: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 ? d : null;
}

/** Minutes elapsed since local midnight. */
export function minutesIntoDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
}

/**
 * Bucket items by the local day of `getDate(item)`, restricted to the week starting at `weekStart`.
 * Returns an entry for each of the 7 days (possibly empty), items sorted chronologically.
 */
export function groupByWeekDay<T>(
  items: T[],
  getDate: (item: T) => DateLike,
  weekStart: Date,
): Array<{ date: Date; key: string; items: T[] }> {
  const days = Array.from({ length: 7 }, (_, i) => addDays(startOfDay(weekStart), i));
  const buckets = new Map<string, Array<{ item: T; time: number }>>();
  for (const day of days) buckets.set(toDateKey(day), []);
  for (const item of items) {
    const d = toDate(getDate(item));
    if (!d) continue;
    const bucket = buckets.get(toDateKey(d));
    if (bucket) bucket.push({ item, time: d.getTime() });
  }
  return days.map((date) => {
    const key = toDateKey(date);
    const entries = (buckets.get(key) ?? []).sort((a, b) => a.time - b.time);
    return { date, key, items: entries.map((e) => e.item) };
  });
}

export interface EventBox {
  /** Offset from the top of the visible hour range, as a percentage (0..100). */
  top: number;
  /** Height as a percentage of the visible hour range. */
  height: number;
  /** True when the event extends before/after the visible range and was clipped. */
  clippedStart: boolean;
  clippedEnd: boolean;
}

/**
 * Vertical placement of an event inside a day column that shows hours [dayStartHour, dayEndHour).
 * Returns null when the event lies completely outside the visible range.
 * `minHeightMinutes` keeps very short events clickable.
 */
export function eventBox(
  start: Date,
  durationMinutes: number,
  dayStartHour = 8,
  dayEndHour = 20,
  minHeightMinutes = 20,
): EventBox | null {
  const rangeStart = dayStartHour * 60;
  const rangeEnd = dayEndHour * 60;
  const span = rangeEnd - rangeStart;
  if (span <= 0) return null;
  const s = minutesIntoDay(start);
  const e = s + Math.max(0, durationMinutes);
  if (e <= rangeStart || s >= rangeEnd) return null;
  const clippedStart = s < rangeStart;
  const clippedEnd = e > rangeEnd;
  const top = Math.max(s, rangeStart) - rangeStart;
  let bottom = Math.min(e, rangeEnd) - rangeStart;
  if (bottom - top < minHeightMinutes) bottom = Math.min(span, top + minHeightMinutes);
  return {
    top: (top / span) * 100,
    height: ((bottom - top) / span) * 100,
    clippedStart,
    clippedEnd,
  };
}

export interface TimedItem {
  id: string;
  start: number; // epoch ms
  end: number; // epoch ms
}

/**
 * Side-by-side layout for overlapping events in one day column. Events that overlap share
 * a "cluster"; each gets a column index and the cluster's column count, so its width is
 * 1 / columns and its left offset is column / columns.
 */
export function layoutOverlaps(items: TimedItem[]): Map<string, { column: number; columns: number }> {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const result = new Map<string, { column: number; columns: number }>();
  let cluster: Array<{ id: string; column: number }> = [];
  let columnEnds: number[] = [];
  let clusterEnd = -Infinity;

  const flush = () => {
    const columns = Math.max(1, columnEnds.length);
    for (const c of cluster) result.set(c.id, { column: c.column, columns });
    cluster = [];
    columnEnds = [];
  };

  for (const item of sorted) {
    if (item.start >= clusterEnd && cluster.length > 0) flush();
    let column = columnEnds.findIndex((end) => end <= item.start);
    if (column === -1) {
      column = columnEnds.length;
      columnEnds.push(item.end);
    } else {
      columnEnds[column] = item.end;
    }
    cluster.push({ id: item.id, column });
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  if (cluster.length > 0) flush();
  return result;
}

/** Hours to label down the side of the calendar: [start, start+1, ..., end-1]. */
export function hourRange(dayStartHour: number, dayEndHour: number): number[] {
  const out: number[] = [];
  for (let h = Math.max(0, dayStartHour); h < Math.min(24, dayEndHour); h++) out.push(h);
  return out;
}

/** "9 AM", "12 PM", "5 PM". */
export function formatHour(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const suffix = h < 12 ? 'AM' : 'PM';
  const display = h % 12 === 0 ? 12 : h % 12;
  return `${display} ${suffix}`;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Human-readable label for a week: "Nov 22 – 28, 2026", "Nov 29 – Dec 5, 2026",
 * "Dec 27, 2026 – Jan 2, 2027".
 */
export function formatWeekRange(weekStart: Date): string {
  const start = startOfDay(weekStart);
  const end = addDays(start, 6);
  const sm = MONTHS_SHORT[start.getMonth()];
  const em = MONTHS_SHORT[end.getMonth()];
  if (start.getFullYear() !== end.getFullYear()) {
    return `${sm} ${start.getDate()}, ${start.getFullYear()} – ${em} ${end.getDate()}, ${end.getFullYear()}`;
  }
  if (start.getMonth() !== end.getMonth()) {
    return `${sm} ${start.getDate()} – ${em} ${end.getDate()}, ${end.getFullYear()}`;
  }
  return `${sm} ${start.getDate()} – ${end.getDate()}, ${end.getFullYear()}`;
}

export type DayBucket = 'today' | 'yesterday' | 'thisWeek' | 'earlier' | 'upcoming';

/** Coarse relative bucket used to group notifications and lists by recency. */
export function dayBucket(date: Date, now: Date = new Date(), weekStartsOn: WeekStartsOn = 0): DayBucket {
  const today = startOfDay(now);
  const d = startOfDay(date);
  if (d.getTime() > today.getTime()) return 'upcoming';
  if (isSameDay(d, today)) return 'today';
  if (isSameDay(d, addDays(today, -1))) return 'yesterday';
  if (d.getTime() >= startOfWeek(today, weekStartsOn).getTime()) return 'thisWeek';
  return 'earlier';
}

export const DAY_BUCKET_LABELS: Record<DayBucket, string> = {
  upcoming: 'Upcoming',
  today: 'Today',
  yesterday: 'Yesterday',
  thisWeek: 'Earlier this week',
  earlier: 'Older',
};

/** Whole days between two dates' local midnights (b - a). */
export function diffInDays(a: Date, b: Date): number {
  const ms = startOfDay(b).getTime() - startOfDay(a).getTime();
  return Math.round(ms / (24 * 3600 * 1000));
}
