import type { Request, Response } from 'express';
import { currentUser } from '../common/access';
import type {
  AvailabilityQuery,
  CreateAppointmentBody,
  ListAppointmentsQuery,
  UpdateAppointmentBody,
} from './appointments.schemas';
import * as service from './appointments.service';

export async function list(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.listAppointments(user, req.query as unknown as ListAppointmentsQuery));
}

export async function create(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const appointment = await service.createAppointment(user, req.body as CreateAppointmentBody);
  res.status(201).json(appointment);
}

export async function update(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.updateAppointment(user, req.params.id, req.body as UpdateAppointmentBody));
}

export async function availability(req: Request, res: Response): Promise<void> {
  res.json(await service.availability(req.params.agentId, req.query as unknown as AvailabilityQuery));
}
