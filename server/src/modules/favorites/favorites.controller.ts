import type { Request, Response } from 'express';
import { currentUser } from '../common/access';
import type { AddFavoriteBody, ListFavoritesQuery } from './favorites.schemas';
import * as service from './favorites.service';

export async function list(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const { includeProperty } = req.query as unknown as ListFavoritesQuery;
  res.json(await service.listFavorites(user.id, includeProperty));
}

export async function ids(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.favoritePropertyIds(user.id));
}

export async function add(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const { propertyId } = req.body as AddFavoriteBody;
  const { favorite, created } = await service.addFavorite(user.id, propertyId);
  res.status(created ? 201 : 200).json(favorite);
}

export async function remove(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  await service.removeFavorite(user.id, req.params.propertyId);
  res.status(204).end();
}
