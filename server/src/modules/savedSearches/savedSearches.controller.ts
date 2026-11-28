import type { Request, Response } from 'express';
import { currentUser } from '../common/access';
import type { CreateSavedSearchBody, UpdateSavedSearchBody } from './savedSearches.schemas';
import * as service from './savedSearches.service';

export async function list(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.listSavedSearches(user.id));
}

export async function create(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const search = await service.createSavedSearch(user.id, req.body as CreateSavedSearchBody);
  res.status(201).json(search);
}

export async function update(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.updateSavedSearch(user.id, req.params.id, req.body as UpdateSavedSearchBody));
}

export async function remove(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  await service.deleteSavedSearch(user.id, req.params.id);
  res.status(204).end();
}

export async function matchCount(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.countMatches(user.id, req.params.id));
}
