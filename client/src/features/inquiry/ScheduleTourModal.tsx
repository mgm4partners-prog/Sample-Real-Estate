import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import type { Appointment, Property } from '@shared';
import { api } from '@/api';
import { getErrorMessage } from '@/api/http';
import { Button, EmptyState, Icon, IconButton, Modal, RadioGroup, Skeleton, TextArea } from '@/components/ui';
import { ROUTES } from '@/App';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useAsync } from '@/hooks';
import { cn } from '@/utils/classNames';
import { formatAddress, formatDate, formatTime } from '@/utils/format';
import '@/styles/features.css';

export interface ScheduleTourModalProps {
  open: boolean;
  onClose: () => void;
  property: Pick<Property, 'id' | 'title' | 'agentId' | 'address'>;
  onScheduled?: (appointment: Appointment) => void;
}

export type TourType = 'in_person' | 'video';

/** How many days ahead a buyer may book, starting tomorrow. */
export const BOOKING_WINDOW_DAYS = 28;
const DAYS_PER_PAGE = 7;
const NOTES_MAX = 500;

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date as YYYY-MM-DD (not UTC, so late-evening users get the right day). */
export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The bookable days: tomorrow onward for `count` days. */
export function upcomingDays(count = BOOKING_WINDOW_DAYS, from = new Date()): Date[] {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
  return Array.from({ length: count }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}

export type DayPart = 'Morning' | 'Afternoon' | 'Evening';

/** Group ISO slot start times by part of day, in chronological order. */
export function groupSlots(slots: string[]): Array<{ part: DayPart; slots: string[] }> {
  const groups: Record<DayPart, string[]> = { Morning: [], Afternoon: [], Evening: [] };
  [...slots]
    .filter((s) => !Number.isNaN(new Date(s).getTime()))
    .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
    .forEach((s) => {
      const h = new Date(s).getHours();
      groups[h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening'].push(s);
    });
  return (Object.keys(groups) as DayPart[]).filter((p) => groups[p].length > 0).map((part) => ({ part, slots: groups[part] }));
}

const TOUR_TYPE_OPTIONS = [
  { value: 'in_person', label: 'In person', description: 'Walk through the home with the agent' },
  { value: 'video', label: 'Video chat', description: 'A live guided tour from your phone' },
];

export function ScheduleTourModal({ open, onClose, property, onScheduled }: ScheduleTourModalProps) {
  const { isAuthenticated } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const days = useMemo(() => upcomingDays(), []);
  const [pageIndex, setPageIndex] = useState(0);
  const [date, setDate] = useState(() => toDateKey(days[0]));
  const [slot, setSlot] = useState<string | null>(null);
  const [tourType, setTourType] = useState<TourType>('in_person');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState<Appointment | null>(null);

  // Reset the wizard every time it is opened.
  useEffect(() => {
    if (!open) return;
    setPageIndex(0);
    setDate(toDateKey(days[0]));
    setSlot(null);
    setTourType('in_person');
    setNotes('');
    setConfirmed(null);
  }, [open, days]);

  const { data: slots, loading, error, reload } = useAsync(
    (signal) =>
      open && isAuthenticated
        ? api.appointments.availability(property.agentId, date, signal)
        : Promise.resolve([] as string[]),
    [open, isAuthenticated, property.agentId, date],
  );

  useEffect(() => setSlot(null), [date]);

  const pageCount = Math.ceil(days.length / DAYS_PER_PAGE);
  const visibleDays = days.slice(pageIndex * DAYS_PER_PAGE, (pageIndex + 1) * DAYS_PER_PAGE);
  const grouped = useMemo(() => groupSlots(slots ?? []), [slots]);
  const monthLabel = formatDate(visibleDays[0], { month: 'long', year: 'numeric' });

  const submit = async () => {
    if (!slot) return;
    setSubmitting(true);
    try {
      const prefix = tourType === 'video' ? '[Video tour] ' : '';
      const body = `${prefix}${notes.trim()}`.trim();
      const appointment = await api.appointments.create({
        propertyId: property.id,
        scheduledAt: slot,
        notes: body || undefined,
      });
      setConfirmed(appointment);
      toast.success('The agent will confirm your tour shortly.', 'Tour requested');
      onScheduled?.(appointment);
    } catch (e) {
      toast.error(getErrorMessage(e, 'That time is no longer available. Please pick another slot.'));
      void reload();
    } finally {
      setSubmitting(false);
    }
  };

  let body: ReactNode;
  let footer: ReactNode = undefined;

  if (!isAuthenticated) {
    body = (
      <EmptyState
        icon="calendar"
        title="Sign in to book a tour"
        description="Create a free account to request tours, track appointments and message agents."
        action={
          <Button to={ROUTES.login(location.pathname + location.search)} leftIcon="user">
            Sign in to continue
          </Button>
        }
      />
    );
  } else if (confirmed) {
    body = (
      <div className="tour-modal__confirmed" role="status">
        <span className="tour-modal__confirmed-icon">
          <Icon name="check" size={28} />
        </span>
        <h3>Tour requested</h3>
        <p className="text-muted">
          {formatDate(confirmed.scheduledAt, { weekday: 'long', month: 'long', day: 'numeric' })} at{' '}
          {formatTime(confirmed.scheduledAt)} · {confirmed.durationMinutes} minutes
        </p>
        <p className="text-sm text-subtle">You will get a notification when the agent confirms.</p>
      </div>
    );
    footer = (
      <>
        <Button variant="ghost" to={ROUTES.appointments}>
          View my appointments
        </Button>
        <Button onClick={onClose}>Done</Button>
      </>
    );
  } else {
    body = (
      <div className="tour-modal">
        <p className="tour-modal__address">
          <Icon name="map-pin" size={16} />
          {formatAddress(property.address)}
        </p>

        <section className="tour-modal__section" aria-label="Choose a date">
          <div className="tour-modal__section-header">
            <h3 className="tour-modal__heading">{monthLabel}</h3>
            <div className="cluster">
              <IconButton
                icon="chevron-left"
                label="Previous week"
                size="sm"
                variant="ghost"
                disabled={pageIndex === 0}
                onClick={() => setPageIndex((i) => Math.max(0, i - 1))}
              />
              <IconButton
                icon="chevron-right"
                label="Next week"
                size="sm"
                variant="ghost"
                disabled={pageIndex >= pageCount - 1}
                onClick={() => setPageIndex((i) => Math.min(pageCount - 1, i + 1))}
              />
            </div>
          </div>
          <div className="tour-modal__days" role="radiogroup" aria-label="Tour date">
            {visibleDays.map((d) => {
              const key = toDateKey(d);
              const active = key === date;
              const weekend = d.getDay() === 0 || d.getDay() === 6;
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={cn('tour-modal__day', { 'tour-modal__day--active': active, 'tour-modal__day--weekend': weekend })}
                  onClick={() => setDate(key)}
                >
                  <span className="tour-modal__day-name">{formatDate(d, { weekday: 'short' })}</span>
                  <span className="tour-modal__day-num">{d.getDate()}</span>
                  <span className="tour-modal__day-month">{formatDate(d, { month: 'short' })}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="tour-modal__section" aria-label="Choose a time" aria-busy={loading}>
          <h3 className="tour-modal__heading">Available times</h3>
          {loading ? (
            <div className="tour-modal__slots">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} variant="rect" height={40} />
              ))}
            </div>
          ) : error ? (
            <div className="tour-modal__notice">
              <p className="text-danger text-sm">{getErrorMessage(error, 'Could not load availability.')}</p>
              <Button size="sm" variant="outline" onClick={() => void reload()}>
                Try again
              </Button>
            </div>
          ) : grouped.length === 0 ? (
            <div className="tour-modal__notice">
              <p className="text-muted text-sm">No open times on this day. Try another date.</p>
            </div>
          ) : (
            grouped.map((g) => (
              <div key={g.part} className="tour-modal__slot-group">
                <span className="tour-modal__slot-label">{g.part}</span>
                <div className="tour-modal__slots" role="radiogroup" aria-label={`${g.part} times`}>
                  {g.slots.map((s) => (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={slot === s}
                      className={cn('tour-modal__slot', { 'tour-modal__slot--active': slot === s })}
                      onClick={() => setSlot(s)}
                    >
                      {formatTime(s)}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </section>

        <RadioGroup
          name="tour-type"
          label="Tour type"
          options={TOUR_TYPE_OPTIONS}
          value={tourType}
          onChange={(v) => setTourType(v as TourType)}
          direction="row"
        />

        <TextArea
          label="Notes for the agent"
          hint="Optional: questions, accessibility needs, who is coming"
          rows={3}
          maxLength={NOTES_MAX}
          showCount
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
    );
    footer = (
      <>
        <span className="tour-modal__summary text-sm text-muted" aria-live="polite">
          {slot
            ? `${formatDate(slot, { weekday: 'short', month: 'short', day: 'numeric' })} · ${formatTime(slot)}`
            : 'Pick a time'}
        </span>
        <Button variant="ghost" onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={!slot} loading={submitting} leftIcon="calendar">
          Request tour
        </Button>
      </>
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Schedule a tour"
      description={property.title}
      size="md"
      footer={footer}
      closeOnOverlayClick={!submitting}
    >
      {body}
    </Modal>
  );
}
