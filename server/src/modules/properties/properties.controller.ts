import type { Request, Response } from 'express';
import type { PropertySearchParams } from '@estatehub/shared';
import { currentUser } from '../common/access';
import type { CreatePropertyBody, FeaturedQuery, MineQuery, UpdatePropertyBody } from './properties.schemas';
import * as service from './properties.service';

export async function search(req: Request, res: Response): Promise<void> {
  const params = req.query as unknown as PropertySearchParams;
  res.json(await service.searchProperties(params));
}

export async function featured(req: Request, res: Response): Promise<void> {
  res.json(await service.featuredProperties(req.query as unknown as FeaturedQuery));
}

export async function getOne(req: Request, res: Response): Promise<void> {
  const property = await service.getProperty(req.params.idOrSlug, {
    user: req.user,
    ip: req.ip,
    userAgent: req.get('user-agent'),
  });
  res.json(property);
}

export async function similar(req: Request, res: Response): Promise<void> {
  const { limit } = req.query as unknown as { limit: number };
  res.json(await service.similarProperties(req.params.id, limit));
}

export async function mine(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.myProperties(user, req.query as unknown as MineQuery));
}

export async function create(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const property = await service.createProperty(user, req.body as CreatePropertyBody);
  res.status(201).location(`/api/v1/properties/${property.slug}`).json(property);
}

export async function update(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.updateProperty(user, req.params.id, req.body as UpdatePropertyBody));
}

export async function remove(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  await service.deleteProperty(user, req.params.id);
  res.status(204).end();
}

export async function setStatus(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.setPropertyStatus(user, req.params.id, req.body.status));
}

/** Lists the statuses an owner may move a listing to (drives the dashboard dropdown). */
export async function transitions(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.statusOptions(user, req.params.id));
}
