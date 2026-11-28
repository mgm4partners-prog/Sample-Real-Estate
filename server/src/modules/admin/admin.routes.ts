import { Router } from 'express';
import { asyncHandler } from '../../lib';
import { authenticate, requireRole, validate } from '../../middleware';
import * as controller from './admin.controller';
import { agentIdParams, pendingAgentsQuery, statsQuery, verifyAgentSchema } from './admin.schemas';

const router = Router();

router.use(authenticate, requireRole('admin'));

router.get('/stats', validate({ query: statsQuery }), asyncHandler(controller.stats));
router.get('/agents/pending', validate({ query: pendingAgentsQuery }), asyncHandler(controller.pendingAgents));
router.post(
  '/agents/:id/verify',
  validate({ params: agentIdParams, body: verifyAgentSchema }),
  asyncHandler(controller.verifyAgent),
);

export default router;
