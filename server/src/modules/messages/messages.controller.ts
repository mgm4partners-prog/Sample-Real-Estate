import type { Request, Response } from 'express';
import { currentUser } from '../common/access';
import type {
  ListConversationsQuery,
  ListMessagesQuery,
  SendMessageBody,
  StartConversationBody,
} from './messages.schemas';
import * as service from './messages.service';

export async function conversations(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.listConversations(user.id, req.query as unknown as ListConversationsQuery));
}

export async function unreadCount(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json({ count: await service.totalUnread(user.id) });
}

export async function start(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const { conversation, created } = await service.startConversation(user, req.body as StartConversationBody);
  res.status(created ? 201 : 200).json(conversation);
}

export async function messages(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.listMessages(user.id, req.params.id, req.query as unknown as ListMessagesQuery));
}

export async function send(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const { body } = req.body as SendMessageBody;
  res.status(201).json(await service.sendMessage(user.id, req.params.id, body));
}

export async function markRead(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  await service.markRead(user.id, req.params.id);
  res.status(204).end();
}
