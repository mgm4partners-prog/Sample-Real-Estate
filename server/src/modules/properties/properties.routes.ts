import { Router } from 'express';
import { asyncHandler } from '../../lib';
import { authenticate, optionalAuth, requireRole, validate } from '../../middleware';
import * as controller from './properties.controller';
import {
  createPropertySchema,
  featuredQuerySchema,
  idOrSlugParams,
  idParams,
  mineQuerySchema,
  searchQuerySchema,
  setStatusSchema,
  similarQuerySchema,
  updatePropertySchema,
} from './properties.schemas';

const router = Router();

// Static paths first so they are not captured by /:idOrSlug.
router.get('/', validate({ query: searchQuerySchema }), asyncHandler(controller.search));
router.get('/featured', validate({ query: featuredQuerySchema }), asyncHandler(controller.featured));
router.get(
  '/mine',
  authenticate,
  requireRole('agent', 'admin'),
  validate({ query: mineQuerySchema }),
  asyncHandler(controller.mine),
);

router.post(
  '/',
  authenticate,
  requireRole('agent', 'admin'),
  validate({ body: createPropertySchema }),
  asyncHandler(controller.create),
);

router.get('/:id/similar', validate({ params: idParams, query: similarQuerySchema }), asyncHandler(controller.similar));
router.get(
  '/:id/transitions',
  authenticate,
  requireRole('agent', 'admin'),
  validate({ params: idParams }),
  asyncHandler(controller.transitions),
);
router.post(
  '/:id/status',
  authenticate,
  requireRole('agent', 'admin'),
  validate({ params: idParams, body: setStatusSchema }),
  asyncHandler(controller.setStatus),
);
router.patch(
  '/:id',
  authenticate,
  requireRole('agent', 'admin'),
  validate({ params: idParams, body: updatePropertySchema }),
  asyncHandler(controller.update),
);
router.delete(
  '/:id',
  authenticate,
  requireRole('agent', 'admin'),
  validate({ params: idParams }),
  asyncHandler(controller.remove),
);

router.get('/:idOrSlug', optionalAuth, validate({ params: idOrSlugParams }), asyncHandler(controller.getOne));

export default router;
