import { useMemo, useState } from 'react';
import type { Appointment, AppointmentStatus } from '@shared/types';
import { api, getErrorMessage } from '@/api';
import { Button, EmptyState, IconButton, Modal, PageLoader, Tabs } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useAsync, useBreakpoint } from '@/hooks';
import {
  ACTION_TARGET,
  AppointmentCard,
  ConfirmDialog,
  WeekCalendar,
  formatWeekRange,
  groupByWeekDay,
  isInWeek,
  isUpcoming,
  shiftWeek,
  startOfWeek,
  type AppointmentAction,
} from '@/features/dashboard';
import { formatDate } from '@/utils/format';
import { APPOINTMENT_STATUS_LABELS } from '@/utils/labels';

type View = 'week' | 'list';
type ListFilter = 'upcoming' | 'past' | AppointmentStatus | 'all';

const LIST_FILTERS: Array<{ value: ListFilter; label: string }> = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'requested', label: APPOINTMENT_STATUS_LABELS.requested },
  { value: 'past', label: 'Past' },
  { value: 'cancelled', label: APPOINTMENT_STATUS_LABELS.cancelled },
  { value: 'all', label: 'All' },
];

function filterList(list: Appointment[], filter: ListFilter, now: number): Appointment[] {
  const byTime = (a: Appointment, b: Appointment) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
  switch (filter) {
    case 'upcoming':
      return list.filter((a) => isUpcoming(a, now)).sort(byTime);
    case 'past':
      return list.filter((a) => new Date(a.scheduledAt).getTime() < now && a.status !== 'cancelled').sort((a, b) => byTime(b, a));
    case 'all':
      return [...list].sort((a, b) => byTime(b, a));
    default:
      return list.filter((a) => a.status === filter).sort(byTime);
  }
}

export default function AppointmentsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const { isMobile } = useBreakpoint();
  const [view, setView] = useState<View>('week');
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [filter, setFilter] = useState<ListFilter>('upcoming');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<{ id: string; action: AppointmentAction } | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);

  const { data, loading, error, reload, setData } = useAsync((signal) => api.appointments.list(signal), []);
  const appointments = useMemo(() => data ?? [], [data]);
  // Snapshot "now" per data load so list memoization stays stable between renders.
  const now = useMemo(() => Date.now(), [data]);

  const weekAppointments = useMemo(
    () => appointments.filter((a) => isInWeek(new Date(a.scheduledAt), weekStart)),
    [appointments, weekStart],
  );
  const listed = useMemo(() => filterList(appointments, filter, now), [appointments, filter, now]);
  const selected = appointments.find((a) => a.id === selectedId) ?? null;
  const pendingRequests = appointments.filter((a) => a.status === 'requested' && isUpcoming(a, now)).length;

  const perform = async (appt: Appointment, action: AppointmentAction) => {
    if (action === 'cancel' && cancelTarget?.id !== appt.id) {
      setCancelTarget(appt);
      return;
    }
    setBusy({ id: appt.id, action });
    try {
      const updated = await api.appointments.update(appt.id, { status: ACTION_TARGET[action] });
      setData((list) => list?.map((a) => (a.id === updated.id ? { ...a, ...updated } : a)));
      toast.success(`Appointment ${APPOINTMENT_STATUS_LABELS[updated.status].toLowerCase()}`);
      setCancelTarget(null);
    } catch (e) {
      toast.error(getErrorMessage(e, 'Could not update the appointment'));
    } finally {
      setBusy(null);
    }
  };

  if (!user) return <PageLoader />;

  // The 7-column grid is unreadable on phones; show the week as an agenda there.
  const weekAsAgenda = isMobile;
  const agendaDays = groupByWeekDay(weekAppointments, (a) => a.scheduledAt, weekStart).filter((d) => d.items.length > 0);

  return (
    <PageContainer
      title="Appointments"
      subtitle={pendingRequests > 0 ? `${pendingRequests} request${pendingRequests === 1 ? '' : 's'} awaiting confirmation` : 'Your scheduled property viewings'}
      size="full"
    >
      <div className="dashboard-page">
        <div className="toolbar">
          <Tabs
            items={[{ id: 'week', label: 'Week' }, { id: 'list', label: 'List', badge: pendingRequests || undefined }]}
            value={view}
            onChange={(id: string) => setView(id as View)}
            variant="pill"
          />
          {view === 'week' ? (
            <div className="week-nav">
              <IconButton icon="chevron-left" label="Previous week" variant="ghost" onClick={() => setWeekStart((w) => shiftWeek(w, -1))} />
              <span className="week-nav__label" aria-live="polite">{formatWeekRange(weekStart)}</span>
              <IconButton icon="chevron-right" label="Next week" variant="ghost" onClick={() => setWeekStart((w) => shiftWeek(w, 1))} />
              <Button size="sm" variant="outline" onClick={() => setWeekStart(startOfWeek(new Date()))}>Today</Button>
            </div>
          ) : (
            <div className="cluster" role="group" aria-label="Filter appointments">
              {LIST_FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  className={`chip${filter === f.value ? ' chip--active' : ''}`}
                  aria-pressed={filter === f.value}
                  onClick={() => setFilter(f.value)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading && !data ? (
          <PageLoader />
        ) : error ? (
          <EmptyState icon="alert" title="Could not load appointments" description={error.message}
            action={<Button onClick={() => void reload()}>Try again</Button>} />
        ) : view === 'week' ? (
          weekAsAgenda ? (
            agendaDays.length === 0 ? (
              <EmptyState icon="calendar" title="Nothing this week" description="Use the arrows to browse other weeks." />
            ) : (
              <div className="agenda">
                {agendaDays.map((day) => (
                  <section key={day.key} className="agenda__day">
                    <h3 className="agenda__date">{formatDate(day.date, { weekday: 'long', month: 'short', day: 'numeric' })}</h3>
                    <div className="stack stack--sm">
                      {day.items.map((a) => (
                        <AppointmentCard key={a.id} appointment={a} role={user.role} onAction={perform}
                          busyAction={busy?.id === a.id ? busy.action : null} />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )
          ) : (
            <>
              <WeekCalendar weekStart={weekStart} appointments={weekAppointments} onSelect={(a) => setSelectedId(a.id)} selectedId={selectedId} />
              {weekAppointments.length === 0 && (
                <p className="text-sm text-muted text-center mt-4">No appointments this week.</p>
              )}
            </>
          )
        ) : listed.length === 0 ? (
          <EmptyState
            icon="calendar"
            title="No appointments"
            description={filter === 'upcoming' ? 'You have no upcoming viewings.' : 'Nothing matches this filter.'}
          />
        ) : (
          <div className="stack stack--sm">
            {listed.map((a) => (
              <AppointmentCard key={a.id} appointment={a} role={user.role} onAction={perform}
                busyAction={busy?.id === a.id ? busy.action : null} />
            ))}
          </div>
        )}
      </div>

      <Modal open={!!selected && !cancelTarget} onClose={() => setSelectedId(null)} title="Appointment" size="md">
        {selected && (
          <AppointmentCard
            appointment={selected}
            role={user.role}
            onAction={perform}
            busyAction={busy?.id === selected.id ? busy.action : null}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={!!cancelTarget}
        title="Cancel this appointment?"
        description={
          cancelTarget
            ? `The viewing of “${cancelTarget.property?.title ?? 'this property'}” on ${formatDate(cancelTarget.scheduledAt, {
                weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
              })} will be cancelled and the other party notified.`
            : undefined
        }
        confirmLabel="Cancel appointment"
        cancelLabel="Keep it"
        danger
        onClose={() => setCancelTarget(null)}
        onConfirm={() => (cancelTarget ? perform(cancelTarget, 'cancel') : undefined)}
      />
    </PageContainer>
  );
}
