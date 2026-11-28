import { Router } from 'express';
import { asyncHandler } from '../../lib';
import { authenticate, requireRole, validate } from '../../middleware';
import * as controller from './agents.controller';
import {
  addReviewSchema,
  agentIdParams,
  agentListingsQuery,
  dashboardQuery,
  listAgentsQuery,
  upsertProfileSchema,
} from './agents.schemas';

const router = Router();

// /me routes MUST be declared before /:id so "me" is not treated as an agent id.
router.get('/me', authenticate, requireRole('agent'), asyncHandler(controller.me));
router.put('/me', authenticate, requireRole('agent'), validate({ body: upsertProfileSchema }), asyncHandler(controller.upsertProfile));
router.get(
  '/me/dashboard',
  authenticate,
  requireRole('agent'),
  validate({ query: dashboardQuery }),
  asyncHandler(controller.dashboard),
);

router.get('/', validate({ query: listAgentsQuery }), asyncHandler(controller.list));
router.get('/:id', validate({ params: agentIdParams }), asyncHandler(controller.getOne));
router.get(
  '/:id/listings',
  validate({ params: agentIdParams, query: agentListingsQuery }),
  asyncHandler(controller.listings),
);
router.get('/:id/reviews', validate({ params: agentIdParams }), asyncHandler(controller.reviews));
router.post(
  '/:id/reviews',
  authenticate,
  validate({ params: agentIdParams, body: addReviewSchema }),
  asyncHandler(controller.addReview),
);
router.delete('/:id/reviews/mine', authenticate, validate({ params: agentIdParams }), asyncHandler(controller.deleteReview));

export default router;
