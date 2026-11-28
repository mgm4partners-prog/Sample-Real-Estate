import type { Request, Response } from 'express';
import { currentUser } from '../common/access';
import type { ListNotificationsQuery } from './notifications.schemas';
import * as service from './notifications.service';

export async function list(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const q = req.query as unknown as ListNotificationsQuery;
  res.json(await service.listNotifications(user.id, q));
}

export async function unreadCount(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json({ count: await service.unreadCount(user.id) });
}

export async function markRead(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.markRead(user.id, req.params.id));
}

export async function markAllRead(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.markAllRead(user.id));
}

export async function remove(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  await service.deleteNotification(user.id, req.params.id);
  res.status(204).end();
}
