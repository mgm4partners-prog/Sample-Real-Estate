import type { Notification, NotificationType, Paginated } from '@estatehub/shared';
import { prisma, logger, HttpError, paginate, buildPaginated } from '../../lib';
import { toNotificationDto } from '../common/mappers';

const log = logger.child({ module: 'notifications' });

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string | null;
}

const MAX_TITLE = 200;
const MAX_BODY = 1000;

const truncate = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

/**
 * Creates an in-app notification. Used by other modules (inquiries,
 * appointments, messages, saved-search alerts, admin). Never throws for
 * delivery problems unless `strict` is set, so a notification failure cannot
 * break the primary operation that triggered it.
 */
export async function createNotification(input: CreateNotificationInput, options: { strict?: boolean } = {}): Promise<Notification | null> {
  try {
    const row = await prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: truncate(input.title, MAX_TITLE),
        body: truncate(input.body, MAX_BODY),
        link: input.link ?? null,
      },
    });
    return toNotificationDto(row);
  } catch (err) {
    log.error({ err, userId: input.userId, type: input.type }, 'Failed to create notification');
    if (options.strict) throw err;
    return null;
  }
}

/** Bulk variant for fan-out (e.g. saved-search alerts). Returns number created. */
export async function createNotifications(inputs: CreateNotificationInput[]): Promise<number> {
  if (!inputs.length) return 0;
  try {
    const result = await prisma.notification.createMany({
      data: inputs.map((n) => ({
        userId: n.userId,
        type: n.type,
        title: truncate(n.title, MAX_TITLE),
        body: truncate(n.body, MAX_BODY),
        link: n.link ?? null,
      })),
    });
    return result.count;
  } catch (err) {
    log.error({ err, count: inputs.length }, 'Failed to create notifications');
    return 0;
  }
}

export interface ListNotificationsOptions {
  page: number;
  pageSize: number;
  unreadOnly?: boolean;
  type?: NotificationType;
}

export async function listNotifications(
  userId: string,
  opts: ListNotificationsOptions,
): Promise<Paginated<Notification> & { unreadCount: number }> {
  const where = {
    userId,
    ...(opts.unreadOnly ? { read: false } : {}),
    ...(opts.type ? { type: opts.type } : {}),
  };
  const { skip, take } = paginate(opts.page, opts.pageSize);
  const [rows, total, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, read: false } }),
  ]);
  return { ...buildPaginated(rows.map(toNotificationDto), total, opts.page, take), unreadCount };
}

export async function unreadCount(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, read: false } });
}

export async function markRead(userId: string, id: string): Promise<Notification> {
  const existing = await prisma.notification.findUnique({ where: { id } });
  if (!existing || existing.userId !== userId) throw HttpError.notFound('Notification not found');
  if (existing.read) return toNotificationDto(existing);
  const row = await prisma.notification.update({ where: { id }, data: { read: true } });
  return toNotificationDto(row);
}

export async function markAllRead(userId: string): Promise<{ updated: number }> {
  const result = await prisma.notification.updateMany({ where: { userId, read: false }, data: { read: true } });
  return { updated: result.count };
}

export async function deleteNotification(userId: string, id: string): Promise<void> {
  const result = await prisma.notification.deleteMany({ where: { id, userId } });
  if (result.count === 0) throw HttpError.notFound('Notification not found');
}
