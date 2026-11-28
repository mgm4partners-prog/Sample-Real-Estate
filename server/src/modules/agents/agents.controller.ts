import type { Request, Response } from 'express';
import { currentUser } from '../common/access';
import type {
  AddReviewBody,
  AgentListingsQuery,
  DashboardQuery,
  ListAgentsQuery,
  UpsertProfileBody,
} from './agents.schemas';
import * as service from './agents.service';

export async function list(req: Request, res: Response): Promise<void> {
  res.json(await service.listAgents(req.query as unknown as ListAgentsQuery));
}

export async function getOne(req: Request, res: Response): Promise<void> {
  res.json(await service.getAgent(req.params.id));
}

export async function listings(req: Request, res: Response): Promise<void> {
  res.json(await service.agentListings(req.params.id, req.query as unknown as AgentListingsQuery));
}

export async function reviews(req: Request, res: Response): Promise<void> {
  res.json(await service.listReviews(req.params.id));
}

export async function addReview(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const { review, created } = await service.addReview(user, req.params.id, req.body as AddReviewBody);
  res.status(created ? 201 : 200).json(review);
}

export async function deleteReview(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  await service.deleteOwnReview(user, req.params.id);
  res.status(204).end();
}

export async function me(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.getMyProfile(user));
}

export async function upsertProfile(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.upsertMyProfile(user, req.body as UpsertProfileBody));
}

export async function dashboard(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.dashboard(user, req.query as unknown as DashboardQuery));
}
