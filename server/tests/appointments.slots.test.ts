import { describe, expect, it } from 'vitest';
import {
  APPOINTMENT_TRANSITIONS,
  allSlots,
  canTransitionAppointment,
  dayWindow,
  generateAvailableSlots,
  hasConflict,
  localTimeToUtc,
  overlaps,
  parseDateOnly,
  withinBusinessHours,
} from '../src/modules/appointments/appointments.slots';

const DATE = '2030-06-03';
const at = (hhmm: string) => new Date(`${DATE}T${hhmm}:00.000Z`);

describe('parseDateOnly', () => {
  it('parses valid calendar dates', () => {
    expect(parseDateOnly('2030-06-03')).toEqual({ y: 2030, m: 6, d: 3 });
    expect(parseDateOnly('2028-02-29')).toEqual({ y: 2028, m: 2, d: 29 });
  });

  it.each(['2030-02-30', '2029-02-29', '2030-13-01', '2030-6-3', '03/06/2030', '', '2030-06-03T00:00'])(
    'rejects %s',
    (value) => {
      expect(parseDateOnly(value)).toBeNull();
    },
  );
});

describe('localTimeToUtc / dayWindow', () => {
  it('applies the timezone offset', () => {
    expect(localTimeToUtc(DATE, 9, 0, 0).toISOString()).toBe('2030-06-03T09:00:00.000Z');
    expect(localTimeToUtc(DATE, 9, 0, -300).toISOString()).toBe('2030-06-03T14:00:00.000Z');
    expect(localTimeToUtc(DATE, 9, 30, 120).toISOString()).toBe('2030-06-03T07:30:00.000Z');
  });

  it('throws on an invalid date', () => {
    expect(() => localTimeToUtc('2030-02-31', 9, 0)).toThrow(RangeError);
  });

  it('spans business hours', () => {
    const { start, end } = dayWindow(DATE);
    expect(start.toISOString()).toBe('2030-06-03T09:00:00.000Z');
    expect(end.toISOString()).toBe('2030-06-03T18:00:00.000Z');
  });
});

describe('overlaps / hasConflict', () => {
  it('detects partial and full overlaps', () => {
    expect(overlaps(at('10:00'), 30, at('10:15'), 30)).toBe(true);
    expect(overlaps(at('10:00'), 120, at('10:30'), 30)).toBe(true);
    expect(overlaps(at('10:30'), 30, at('10:00'), 120)).toBe(true);
  });

  it('treats touching intervals as free', () => {
    expect(overlaps(at('10:00'), 30, at('10:30'), 30)).toBe(false);
    expect(overlaps(at('10:30'), 30, at('10:00'), 30)).toBe(false);
  });

  it('checks a list of bookings', () => {
    const booked = [{ scheduledAt: at('11:00'), durationMinutes: 60 }];
    expect(hasConflict(at('11:30'), 30, booked)).toBe(true);
    expect(hasConflict(at('12:00'), 30, booked)).toBe(false);
    expect(hasConflict(at('10:30'), 30, booked)).toBe(false);
    expect(hasConflict(at('10:30'), 60, booked)).toBe(true);
    expect(hasConflict(at('10:30'), 30, [])).toBe(false);
  });
});

describe('allSlots / generateAvailableSlots', () => {
  it('produces 18 half-hour slots from 09:00 to 17:30', () => {
    const slots = allSlots(DATE);
    expect(slots).toHaveLength(18);
    expect(slots[0].toISOString()).toBe('2030-06-03T09:00:00.000Z');
    expect(slots[17].toISOString()).toBe('2030-06-03T17:30:00.000Z');
  });

  it('honours custom hours and step', () => {
    expect(allSlots(DATE, { startHour: 10, endHour: 12, slotMinutes: 60 }).map((d) => d.toISOString())).toEqual([
      '2030-06-03T10:00:00.000Z',
      '2030-06-03T11:00:00.000Z',
    ]);
  });

  it('returns every slot for an empty calendar', () => {
    const slots = generateAvailableSlots(DATE, []);
    expect(slots).toHaveLength(18);
    expect(slots[0]).toBe('2030-06-03T09:00:00.000Z');
  });

  it('removes slots overlapping bookings', () => {
    const slots = generateAvailableSlots(DATE, [{ scheduledAt: at('10:00'), durationMinutes: 60 }]);
    expect(slots).toHaveLength(16);
    expect(slots).not.toContain('2030-06-03T10:00:00.000Z');
    expect(slots).not.toContain('2030-06-03T10:30:00.000Z');
    expect(slots).toContain('2030-06-03T11:00:00.000Z');
  });

  it('removes both slots touched by an off-grid booking', () => {
    const slots = generateAvailableSlots(DATE, [{ scheduledAt: at('09:45'), durationMinutes: 30 }]);
    expect(slots).not.toContain('2030-06-03T09:30:00.000Z');
    expect(slots).not.toContain('2030-06-03T10:00:00.000Z');
    expect(slots).toHaveLength(16);
  });

  it('drops slots before now + lead time', () => {
    const slots = generateAvailableSlots(DATE, [], { now: at('12:10'), minLeadMinutes: 60 });
    expect(slots[0]).toBe('2030-06-03T13:30:00.000Z');
    expect(slots).toHaveLength(9);
  });

  it('returns nothing for a day fully in the past', () => {
    expect(generateAvailableSlots(DATE, [], { now: new Date('2030-06-04T00:00:00Z') })).toEqual([]);
  });

  it('shifts the window with the timezone offset', () => {
    const slots = generateAvailableSlots(DATE, [], { tzOffsetMinutes: -300 });
    expect(slots[0]).toBe('2030-06-03T14:00:00.000Z');
    expect(slots[slots.length - 1]).toBe('2030-06-03T22:30:00.000Z');
  });
});

describe('withinBusinessHours', () => {
  it('accepts aligned slots that end by closing time', () => {
    expect(withinBusinessHours(at('09:00'), 30)).toBe(true);
    expect(withinBusinessHours(at('17:30'), 30)).toBe(true);
    expect(withinBusinessHours(at('17:00'), 60)).toBe(true);
  });

  it('rejects slots outside hours or off the grid', () => {
    expect(withinBusinessHours(at('08:30'), 30)).toBe(false);
    expect(withinBusinessHours(at('17:30'), 60)).toBe(false);
    expect(withinBusinessHours(at('09:15'), 30)).toBe(false);
    expect(withinBusinessHours(new Date('2030-06-03T09:00:30.000Z'), 30)).toBe(false);
  });

  it('evaluates in the local zone', () => {
    // 14:00Z is 09:00 at UTC-5.
    expect(withinBusinessHours(at('14:00'), 30, { tzOffsetMinutes: -300 })).toBe(true);
    expect(withinBusinessHours(at('09:00'), 30, { tzOffsetMinutes: -300 })).toBe(false);
  });
});

describe('appointment state machine', () => {
  it('has terminal states with no exits', () => {
    expect(APPOINTMENT_TRANSITIONS.cancelled).toEqual([]);
    expect(APPOINTMENT_TRANSITIONS.completed).toEqual([]);
  });

  it('lets only the agent confirm or complete', () => {
    expect(canTransitionAppointment('requested', 'confirmed', 'agent').ok).toBe(true);
    expect(canTransitionAppointment('requested', 'confirmed', 'buyer')).toMatchObject({ ok: false });
    expect(canTransitionAppointment('confirmed', 'completed', 'agent').ok).toBe(true);
    expect(canTransitionAppointment('confirmed', 'completed', 'buyer').ok).toBe(false);
  });

  it('lets either party cancel an open appointment', () => {
    expect(canTransitionAppointment('requested', 'cancelled', 'buyer').ok).toBe(true);
    expect(canTransitionAppointment('confirmed', 'cancelled', 'agent').ok).toBe(true);
  });

  it('rejects invalid and no-op transitions with a reason', () => {
    const skip = canTransitionAppointment('requested', 'completed', 'agent');
    expect(skip.ok).toBe(false);
    expect(skip.reason).toMatch(/requested to completed/);
    expect(canTransitionAppointment('cancelled', 'confirmed', 'agent').ok).toBe(false);
    expect(canTransitionAppointment('confirmed', 'confirmed', 'agent').reason).toMatch(/already/);
  });
});
