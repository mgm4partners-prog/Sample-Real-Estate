import type { Request, Response } from 'express';
import { currentUser } from '../common/access';
import type { CreateInquiryBody, ListInquiriesQuery, SentInquiriesQuery, UpdateInquiryBody } from './inquiries.schemas';
import * as service from './inquiries.service';

export async function create(req: Request, res: Response): Promise<void> {
  const { inquiry, created } = await service.createInquiry(req.body as CreateInquiryBody, req.user);
  res.status(created ? 201 : 200).json(inquiry);
}

export async function listForAgent(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.listForAgent(user, req.query as unknown as ListInquiriesQuery));
}

export async function listSent(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.listSent(user.id, req.query as unknown as SentInquiriesQuery));
}

export async function updateStatus(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const { status } = req.body as UpdateInquiryBody;
  res.json(await service.updateStatus(user, req.params.id, status));
}
