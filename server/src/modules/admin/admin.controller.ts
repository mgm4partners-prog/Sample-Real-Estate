import type { Request, Response } from 'express';
import { currentUser } from '../common/access';
import type { PendingAgentsQuery, StatsQuery, VerifyAgentBody } from './admin.schemas';
import * as service from './admin.service';

export async function stats(req: Request, res: Response): Promise<void> {
  res.json(await service.stats(req.query as unknown as StatsQuery));
}

export async function pendingAgents(req: Request, res: Response): Promise<void> {
  res.json(await service.pendingAgents(req.query as unknown as PendingAgentsQuery));
}

export async function verifyAgent(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.setAgentVerified(user.id, req.params.id, req.body as VerifyAgentBody));
}
