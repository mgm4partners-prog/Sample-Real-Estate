import { useEffect, useMemo, useState } from 'react';
import type { Appointment } from '@shared/types';
import { formatTime } from '@/utils/format';
import { APPOINTMENT_STATUS_LABELS } from '@/utils/labels';
import { cn } from '@/utils/classNames';
import {
  eventBox,
  formatHour,
  getWeekDays,
  groupByWeekDay,
  hourRange,
  isSameDay,
  layoutOverlaps,
  minutesIntoDay,
  type WeekStartsOn,
} from './calendar';
import { appointmentEnd } from './appointments';

export interface WeekCalendarProps {
  weekStart: Date;
  appointments: Appointment[];
  onSelect: (appt: Appointment) => void;
  weekStartsOn?: WeekStartsOn;
  dayStartHour?: number;
  dayEndHour?: number;
  selectedId?: string | null;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOUR_HEIGHT = 48; // px per hour row

/** Seven-column time grid with absolutely positioned, overlap-aware appointment blocks. */
export function WeekCalendar({
  weekStart,
  appointments,
  onSelect,
  weekStartsOn = 0,
  dayStartHour = 7,
  dayEndHour = 21,
  selectedId,
}: WeekCalendarProps) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Widen the visible range so out-of-hours appointments stay visible.
  const [startHour, endHour] = useMemo(() => {
    let lo = dayStartHour;
    let hi = dayEndHour;
    for (const a of appointments) {
      const s = new Date(a.scheduledAt);
      const e = new Date(appointmentEnd(a));
      const endHour = e.getHours() + (e.getMinutes() > 0 ? 1 : 0);
      lo = Math.min(lo, s.getHours());
      // An appointment ending exactly at midnight (or wrapping past it) extends to the end of the day.
      hi = Math.max(hi, endHour === 0 || e.getDate() !== s.getDate() ? 24 : endHour);
    }
    return [Math.max(0, lo), Math.min(24, hi)];
  }, [appointments, dayStartHour, dayEndHour]);

  const days = useMemo(() => getWeekDays(weekStart, weekStartsOn), [weekStart, weekStartsOn]);
  const grouped = useMemo(
    () => groupByWeekDay(appointments, (a) => a.scheduledAt, days[0]),
    [appointments, days],
  );
  const hours = hourRange(startHour, endHour);
  const totalHeight = hours.length * HOUR_HEIGHT;
  const nowMinutes = minutesIntoDay(now);
  const nowInRange = nowMinutes >= startHour * 60 && nowMinutes < endHour * 60;

  return (
    <div className="week-calendar" role="grid" aria-label="Week calendar">
      <div className="week-calendar__header" role="row">
        <div className="week-calendar__corner" aria-hidden="true" />
        {days.map((day) => (
          <div
            key={day.toISOString()}
            role="columnheader"
            className={cn('week-calendar__day-head', isSameDay(day, now) && 'week-calendar__day-head--today')}
          >
            <span className="week-calendar__dow">{DAY_NAMES[day.getDay()]}</span>
            <span className="week-calendar__date">{day.getDate()}</span>
          </div>
        ))}
      </div>
      <div className="week-calendar__body" style={{ height: totalHeight }}>
        <div className="week-calendar__hours" aria-hidden="true">
          {hours.map((h) => (
            <div key={h} className="week-calendar__hour" style={{ height: HOUR_HEIGHT }}>
              <span>{formatHour(h)}</span>
            </div>
          ))}
        </div>
        {grouped.map(({ date, key, items }) => {
          const layout = layoutOverlaps(
            items.map((a) => ({ id: a.id, start: new Date(a.scheduledAt).getTime(), end: appointmentEnd(a) })),
          );
          const isToday = isSameDay(date, now);
          return (
            <div
              key={key}
              role="gridcell"
              aria-label={`${date.toDateString()}: ${items.length} appointment${items.length === 1 ? '' : 's'}`}
              className={cn('week-calendar__col', isToday && 'week-calendar__col--today')}
            >
              {hours.map((h) => (
                <div key={h} className="week-calendar__slot" style={{ height: HOUR_HEIGHT }} />
              ))}
              {isToday && nowInRange && (
                <div
                  className="week-calendar__now"
                  style={{ top: ((nowMinutes - startHour * 60) / ((endHour - startHour) * 60)) * 100 + '%' }}
                  aria-hidden="true"
                />
              )}
              {items.map((appt) => {
                const box = eventBox(new Date(appt.scheduledAt), appt.durationMinutes || 30, startHour, endHour);
                if (!box) return null;
                const pos = layout.get(appt.id) ?? { column: 0, columns: 1 };
                return (
                  <button
                    key={appt.id}
                    type="button"
                    className={cn(
                      'week-calendar__event',
                      `week-calendar__event--${appt.status}`,
                      selectedId === appt.id && 'week-calendar__event--selected',
                    )}
                    style={{
                      top: `${box.top}%`,
                      height: `${box.height}%`,
                      left: `calc(${(pos.column / pos.columns) * 100}% + 2px)`,
                      width: `calc(${100 / pos.columns}% - 4px)`,
                    }}
                    onClick={() => onSelect(appt)}
                    title={`${formatTime(appt.scheduledAt)} · ${appt.property?.title ?? 'Viewing'} · ${APPOINTMENT_STATUS_LABELS[appt.status]}`}
                  >
                    <span className="week-calendar__event-time">{formatTime(appt.scheduledAt)}</span>
                    <span className="week-calendar__event-title">{appt.property?.title ?? 'Property viewing'}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
