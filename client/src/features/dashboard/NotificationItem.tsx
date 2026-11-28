import { Link } from 'react-router-dom';
import type { Notification, NotificationType } from '@shared/types';
import { Icon, IconButton, type IconName } from '@/components/ui';
import { formatDateTime, formatRelativeTime } from '@/utils/format';
import { cn } from '@/utils/classNames';

export const NOTIFICATION_ICONS: Record<NotificationType, IconName> = {
  inquiry: 'mail',
  appointment: 'calendar',
  message: 'chat',
  price_drop: 'chevron-down',
  saved_search: 'search',
  system: 'info',
};

export const NOTIFICATION_TYPE_LABELS: Record<NotificationType, string> = {
  inquiry: 'Inquiries',
  appointment: 'Appointments',
  message: 'Messages',
  price_drop: 'Price drops',
  saved_search: 'Saved searches',
  system: 'System',
};

export interface NotificationItemProps {
  notification: Notification;
  onMarkRead: (n: Notification) => void;
  onOpen?: (n: Notification) => void;
}

/** Notifications only link to in-app paths; anything else renders as plain text. */
function internalPath(link?: string | null): string | null {
  if (!link) return null;
  return link.startsWith('/') && !link.startsWith('//') ? link : null;
}

export function NotificationItem({ notification: n, onMarkRead, onOpen }: NotificationItemProps) {
  const path = internalPath(n.link);
  const content = (
    <>
      <span className={cn('notification-item__icon', `notification-item__icon--${n.type}`)} aria-hidden="true">
        <Icon name={NOTIFICATION_ICONS[n.type] ?? 'bell'} size={18} />
      </span>
      <span className="notification-item__text">
        <span className="notification-item__title">{n.title}</span>
        <span className="notification-item__body">{n.body}</span>
        <time className="notification-item__time" dateTime={n.createdAt} title={formatDateTime(n.createdAt)}>
          {formatRelativeTime(n.createdAt)}
        </time>
      </span>
    </>
  );

  return (
    <li className={cn('notification-item', !n.read && 'notification-item--unread')}>
      {path ? (
        <Link to={path} className="notification-item__main" onClick={() => onOpen?.(n)}>
          {content}
        </Link>
      ) : (
        <div className="notification-item__main">{content}</div>
      )}
      {!n.read && (
        <>
          <span className="sr-only">Unread</span>
          <IconButton icon="check" label={`Mark “${n.title}” as read`} size="sm" variant="ghost" onClick={() => onMarkRead(n)} />
        </>
      )}
    </li>
  );
}
