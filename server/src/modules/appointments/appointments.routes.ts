import { Router } from 'express';
import { asyncHandler } from '../../lib';
import { authenticate, validate } from '../../middleware';
import * as controller from './appointments.controller';
import {
  appointmentIdParams,
  availabilityParams,
  availabilityQuery,
  createAppointmentSchema,
  listAppointmentsQuery,
  updateAppointmentSchema,
} from './appointments.schemas';

const router = Router();

// Public: anyone can see when an agent is free before signing in to book.
router.get(
  '/availability/:agentId',
  validate({ params: availabilityParams, query: availabilityQuery }),
  asyncHandler(controller.availability),
);

router.get('/', authenticate, validate({ query: listAppointmentsQuery }), asyncHandler(controller.list));
router.post('/', authenticate, validate({ body: createAppointmentSchema }), asyncHandler(controller.create));
router.patch(
  '/:id',
  authenticate,
  validate({ params: appointmentIdParams, body: updateAppointmentSchema }),
  asyncHandler(controller.update),
);

export default router;
