import { describe, expect, it } from 'vitest';
import {
  addDays,
  dayBucket,
  diffInDays,
  endOfWeek,
  eventBox,
  formatHour,
  formatWeekRange,
  fromDateKey,
  getWeekDays,
  groupByWeekDay,
  hourRange,
  isInWeek,
  isSameDay,
  layoutOverlaps,
  shiftWeek,
  startOfWeek,
  toDateKey,
} from '../../dashboard/calendar';

// Local-time constructors keep these tests independent of the machine's time zone.
const d = (y: number, m: number, day: number, h = 0, min = 0) => new Date(y, m - 1, day, h, min);

describe('startOfWeek / endOfWeek', () => {
  it('returns the previous Sunday at local midnight by default', () => {
    // Wednesday, Nov 25 2026 at 3:30 PM
    const start = startOfWeek(d(2026, 11, 25, 15, 30));
    expect(start).toEqual(d(2026, 11, 22));
    expect(start.getDay()).toBe(0);
  });

  it('supports Monday-start weeks', () => {
    expect(startOfWeek(d(2026, 11, 25), 1)).toEqual(d(2026, 11, 23));
    // A Sunday belongs to the week that started the previous Monday.
    expect(startOfWeek(d(2026, 11, 29), 1)).toEqual(d(2026, 11, 23));
  });

  it('is idempotent for a date that is already the week start', () => {
    const sunday = d(2026, 11, 22);
    expect(startOfWeek(sunday)).toEqual(sunday);
  });

  it('crosses month and year boundaries', () => {
    expect(startOfWeek(d(2027, 1, 1))).toEqual(d(2026, 12, 27));
    expect(startOfWeek(d(2026, 3, 2), 1)).toEqual(d(2026, 3, 2));
    expect(startOfWeek(d(2026, 3, 1), 1)).toEqual(d(2026, 2, 23));
  });

  it('endOfWeek is the exclusive start of the next week', () => {
    expect(endOfWeek(d(2026, 11, 25))).toEqual(d(2026, 11, 29));
  });

  it('does not mutate its input', () => {
    const input = d(2026, 11, 25, 10);
    startOfWeek(input);
    expect(input).toEqual(d(2026, 11, 25, 10));
  });
});

describe('getWeekDays / shiftWeek / addDays', () => {
  it('returns seven consecutive local midnights', () => {
    const days = getWeekDays(d(2026, 11, 25));
    expect(days).toHaveLength(7);
    expect(days[0]).toEqual(d(2026, 11, 22));
    expect(days[6]).toEqual(d(2026, 11, 28));
    days.forEach((day, i) => {
      expect(day.getHours()).toBe(0);
      if (i > 0) expect(diffInDays(days[i - 1], day)).toBe(1);
    });
  });

  it('keeps calendar days across a DST transition', () => {
    // US DST ends on Nov 1 2026; whatever the zone, adding days must land on midnight.
    const start = d(2026, 10, 31);
    const next = addDays(start, 1);
    expect(next.getDate()).toBe(1);
    expect(next.getHours()).toBe(0);
  });

  it('shifts weeks forward and backward', () => {
    const start = d(2026, 11, 22);
    expect(shiftWeek(start, 1)).toEqual(d(2026, 11, 29));
    expect(shiftWeek(start, -2)).toEqual(d(2026, 11, 8));
  });
});

describe('date keys and comparisons', () => {
  it('formats local date keys with zero padding', () => {
    expect(toDateKey(d(2026, 3, 7, 23, 59))).toBe('2026-03-07');
  });

  it('round-trips keys and rejects invalid ones', () => {
    expect(fromDateKey('2026-11-28')).toEqual(d(2026, 11, 28));
    expect(fromDateKey('2026-02-30')).toBeNull();
    expect(fromDateKey('28/11/2026')).toBeNull();
  });

  it('compares days ignoring time', () => {
    expect(isSameDay(d(2026, 11, 28, 1), d(2026, 11, 28, 23))).toBe(true);
    expect(isSameDay(d(2026, 11, 28), d(2026, 11, 29))).toBe(false);
  });

  it('checks week membership with an exclusive end', () => {
    const start = d(2026, 11, 22);
    expect(isInWeek(d(2026, 11, 22), start)).toBe(true);
    expect(isInWeek(d(2026, 11, 28, 23, 59), start)).toBe(true);
    expect(isInWeek(d(2026, 11, 29), start)).toBe(false);
    expect(isInWeek(d(2026, 11, 21, 23, 59), start)).toBe(false);
  });
});

describe('groupByWeekDay', () => {
  it('buckets items into the seven days and sorts each day chronologically', () => {
    const items = [
      { id: 'a', at: d(2026, 11, 24, 15).toISOString() },
      { id: 'b', at: d(2026, 11, 24, 9).toISOString() },
      { id: 'c', at: d(2026, 11, 28, 12).toISOString() },
      { id: 'out', at: d(2026, 11, 30, 12).toISOString() },
      { id: 'bad', at: 'not a date' },
    ];
    const days = groupByWeekDay(items, (i) => i.at, d(2026, 11, 22));
    expect(days).toHaveLength(7);
    expect(days[2].key).toBe('2026-11-24');
    expect(days[2].items.map((i) => i.id)).toEqual(['b', 'a']);
    expect(days[6].items.map((i) => i.id)).toEqual(['c']);
    expect(days.flatMap((day) => day.items).map((i) => i.id)).not.toContain('out');
  });
});

describe('eventBox', () => {
  it('positions an event inside the visible range as percentages', () => {
    // Range 8:00-20:00 = 720 minutes; 11:00 for 60 minutes -> top 180/720, height 60/720.
    const box = eventBox(d(2026, 11, 24, 11), 60, 8, 20);
    expect(box).not.toBeNull();
    expect(box!.top).toBeCloseTo(25);
    expect(box!.height).toBeCloseTo(8.333, 2);
    expect(box!.clippedStart).toBe(false);
    expect(box!.clippedEnd).toBe(false);
  });

  it('clips events that start before or end after the range', () => {
    const early = eventBox(d(2026, 11, 24, 7), 120, 8, 20)!;
    expect(early.top).toBe(0);
    expect(early.clippedStart).toBe(true);
    expect(early.height).toBeCloseTo((60 / 720) * 100);

    const late = eventBox(d(2026, 11, 24, 19, 30), 90, 8, 20)!;
    expect(late.clippedEnd).toBe(true);
    expect(late.top + late.height).toBeCloseTo(100);
  });

  it('returns null outside the range and enforces a minimum height', () => {
    expect(eventBox(d(2026, 11, 24, 6), 60, 8, 20)).toBeNull();
    expect(eventBox(d(2026, 11, 24, 20), 30, 8, 20)).toBeNull();
    const tiny = eventBox(d(2026, 11, 24, 10), 5, 8, 20, 20)!;
    expect(tiny.height).toBeCloseTo((20 / 720) * 100);
  });
});

describe('layoutOverlaps', () => {
  const at = (h: number, m = 0) => d(2026, 11, 24, h, m).getTime();

  it('gives non-overlapping events a full-width single column', () => {
    const layout = layoutOverlaps([
      { id: 'a', start: at(9), end: at(10) },
      { id: 'b', start: at(10), end: at(11) },
    ]);
    expect(layout.get('a')).toEqual({ column: 0, columns: 1 });
    expect(layout.get('b')).toEqual({ column: 0, columns: 1 });
  });

  it('splits overlapping events into columns and reuses free columns', () => {
    const layout = layoutOverlaps([
      { id: 'a', start: at(9), end: at(11) },
      { id: 'b', start: at(9, 30), end: at(10) },
      { id: 'c', start: at(10), end: at(10, 30) },
      { id: 'd', start: at(12), end: at(13) },
    ]);
    expect(layout.get('a')).toEqual({ column: 0, columns: 2 });
    expect(layout.get('b')).toEqual({ column: 1, columns: 2 });
    // c starts when b ends, so it takes b's column.
    expect(layout.get('c')).toEqual({ column: 1, columns: 2 });
    expect(layout.get('d')).toEqual({ column: 0, columns: 1 });
  });

  it('handles an empty list', () => {
    expect(layoutOverlaps([]).size).toBe(0);
  });
});

describe('labels', () => {
  it('formats week ranges within a month, across months and across years', () => {
    expect(formatWeekRange(d(2026, 11, 22))).toBe('Nov 22 – 28, 2026');
    expect(formatWeekRange(d(2026, 11, 29))).toBe('Nov 29 – Dec 5, 2026');
    expect(formatWeekRange(d(2026, 12, 27))).toBe('Dec 27, 2026 – Jan 2, 2027');
  });

  it('formats hours on a 12-hour clock', () => {
    expect(formatHour(0)).toBe('12 AM');
    expect(formatHour(9)).toBe('9 AM');
    expect(formatHour(12)).toBe('12 PM');
    expect(formatHour(17)).toBe('5 PM');
  });

  it('builds hour ranges clamped to the day', () => {
    expect(hourRange(8, 12)).toEqual([8, 9, 10, 11]);
    expect(hourRange(-2, 2)).toEqual([0, 1]);
    expect(hourRange(22, 30)).toEqual([22, 23]);
  });
});

describe('dayBucket / diffInDays', () => {
  const now = d(2026, 11, 26, 14); // Thursday

  it('classifies dates relative to now', () => {
    expect(dayBucket(d(2026, 11, 26, 1), now)).toBe('today');
    expect(dayBucket(d(2026, 11, 25, 23), now)).toBe('yesterday');
    expect(dayBucket(d(2026, 11, 22, 9), now)).toBe('thisWeek');
    expect(dayBucket(d(2026, 11, 21, 9), now)).toBe('earlier');
    expect(dayBucket(d(2026, 11, 27, 9), now)).toBe('upcoming');
  });

  it('counts whole days between local midnights', () => {
    expect(diffInDays(d(2026, 11, 1, 23), d(2026, 11, 2, 1))).toBe(1);
    expect(diffInDays(d(2026, 11, 28), d(2026, 11, 21))).toBe(-7);
  });
});
