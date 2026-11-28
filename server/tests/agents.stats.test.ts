import { describe, expect, it } from 'vitest';
import { averageRating, fillDailySeries, startOfUtcDay, startOfUtcYear, utcDay } from '../src/modules/agents/agents.stats';

const NOW = new Date('2030-03-02T15:45:00.000Z');

describe('date helpers', () => {
  it('formats UTC days', () => {
    expect(utcDay(NOW)).toBe('2030-03-02');
  });

  it('finds the start of a day, crossing month boundaries', () => {
    expect(startOfUtcDay(NOW).toISOString()).toBe('2030-03-02T00:00:00.000Z');
    expect(startOfUtcDay(NOW, 2).toISOString()).toBe('2030-02-28T00:00:00.000Z');
  });

  it('finds the start of the year', () => {
    expect(startOfUtcYear(NOW).toISOString()).toBe('2030-01-01T00:00:00.000Z');
  });
});

describe('fillDailySeries', () => {
  it('produces a dense, oldest-first series ending today', () => {
    const series = fillDailySeries([], 30, NOW);
    expect(series).toHaveLength(30);
    expect(series[0].date).toBe('2030-02-01');
    expect(series[29].date).toBe('2030-03-02');
    expect(series.every((d) => d.views === 0)).toBe(true);
  });

  it('places counts on their days and converts bigint', () => {
    const series = fillDailySeries(
      [
        { day: '2030-02-28', views: 5n },
        { day: '2030-03-02', views: 2 },
        { day: '2029-12-31', views: 99 }, // outside the window: ignored
      ],
      3,
      NOW,
    );
    expect(series).toEqual([
      { date: '2030-02-28', views: 5 },
      { date: '2030-03-01', views: 0 },
      { date: '2030-03-02', views: 2 },
    ]);
  });
});

describe('averageRating', () => {
  it('averages and rounds to two decimals', () => {
    expect(averageRating(14, 3)).toBe(4.67);
    expect(averageRating(10, 2)).toBe(5);
  });

  it('is 0 without reviews', () => {
    expect(averageRating(0, 0)).toBe(0);
  });
});
