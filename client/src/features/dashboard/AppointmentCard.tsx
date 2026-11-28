import { Link } from 'react-router-dom';
import type { Appointment, UserRole } from '@shared/types';
import { Badge, Button, Icon } from '@/components/ui';
import { ROUTES } from '@/App';
import { formatAddress, formatDate, formatTime } from '@/utils/format';
import { APPOINTMENT_STATUS_LABELS, STATUS_BADGE_VARIANT } from '@/utils/labels';
import { cn } from '@/utils/classNames';
import { ACTION_LABEL, availableActions, counterpartLabel, type AppointmentAction } from './appointments';

export interface AppointmentCardProps {
  appointment: Appointment;
  role: UserRole;
  onAction?: (appt: Appointment, action: AppointmentAction) => void;
  busyAction?: AppointmentAction | null;
  compact?: boolean;
  selected?: boolean;
  onSelect?: (appt: Appointment) => void;
}

/** One appointment with date block, property, counterpart, status and permitted actions. */
export function AppointmentCard({
  appointment: appt,
  role,
  onAction,
  busyAction,
  compact,
  selected,
  onSelect,
}: AppointmentCardProps) {
  const date = new Date(appt.scheduledAt);
  const actions = onAction ? availableActions(appt, role) : [];
  return (
    <article
      className={cn('appointment-card', compact && 'appointment-card--compact', selected && 'appointment-card--selected')}
    >
      <div className="appointment-card__date" aria-hidden="true">
        <span className="appointment-card__month">{formatDate(date, { month: 'short' })}</span>
        <span className="appointment-card__day">{date.getDate()}</span>
      </div>
      <div className="appointment-card__body">
        <div className="appointment-card__title-row">
          {onSelect ? (
            <button type="button" className="appointment-card__title appointment-card__title--button" onClick={() => onSelect(appt)}>
              {appt.property?.title ?? 'Property viewing'}
            </button>
          ) : appt.property ? (
            <Link to={ROUTES.property(appt.property.slug)} className="appointment-card__title">
              {appt.property.title}
            </Link>
          ) : (
            <span className="appointment-card__title">Property viewing</span>
          )}
          <Badge variant={STATUS_BADGE_VARIANT[appt.status]} size="sm">
            {APPOINTMENT_STATUS_LABELS[appt.status]}
          </Badge>
        </div>
        <p className="appointment-card__meta">
          <Icon name="calendar" size={14} />
          <time dateTime={appt.scheduledAt}>
            {formatDate(date, { weekday: 'short', month: 'short', day: 'numeric' })} · {formatTime(date)}
          </time>
          <span aria-hidden="true">·</span>
          <span>{appt.durationMinutes || 30} min</span>
        </p>
        {!compact && appt.property?.address && (
          <p className="appointment-card__meta">
            <Icon name="map-pin" size={14} />
            {formatAddress(appt.property.address)}
          </p>
        )}
        {!compact && (
          <p className="appointment-card__meta">
            <Icon name="user" size={14} />
            {counterpartLabel(appt, role)}
            {role !== 'buyer' && appt.buyer?.email && (
              <a href={`mailto:${appt.buyer.email}`} className="appointment-card__email">
                {appt.buyer.email}
              </a>
            )}
          </p>
        )}
        {!compact && appt.notes && <p className="appointment-card__notes">“{appt.notes}”</p>}
        {actions.length > 0 && (
          <div className="appointment-card__actions">
            {actions.map((action) => (
              <Button
                key={action}
                size="sm"
                variant={action === 'cancel' ? 'ghost' : action === 'confirm' ? 'primary' : 'secondary'}
                loading={busyAction === action}
                disabled={!!busyAction && busyAction !== action}
                onClick={() => onAction?.(appt, action)}
              >
                {ACTION_LABEL[action]}
              </Button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
