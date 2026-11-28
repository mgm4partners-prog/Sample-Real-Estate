import { Router } from 'express';
import { asyncHandler } from '../../lib';
import { authenticate, optionalAuth, publicWriteLimiter, requireRole, validate } from '../../middleware';
import * as controller from './inquiries.controller';
import {
  createInquirySchema,
  inquiryIdParams,
  listInquiriesQuery,
  sentInquiriesQuery,
  updateInquirySchema,
} from './inquiries.schemas';

const router = Router();

// Public: anonymous visitors can contact the listing agent.
router.post(
  '/',
  publicWriteLimiter,
  optionalAuth,
  validate({ body: createInquirySchema }),
  asyncHandler(controller.create),
);

router.get(
  '/',
  authenticate,
  requireRole('agent', 'admin'),
  validate({ query: listInquiriesQuery }),
  asyncHandler(controller.listForAgent),
);
router.get('/sent', authenticate, validate({ query: sentInquiriesQuery }), asyncHandler(controller.listSent));
router.patch(
  '/:id',
  authenticate,
  requireRole('agent', 'admin'),
  validate({ params: inquiryIdParams, body: updateInquirySchema }),
  asyncHandler(controller.updateStatus),
);

export default router;
