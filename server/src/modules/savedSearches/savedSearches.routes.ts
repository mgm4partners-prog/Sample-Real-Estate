import { Router } from 'express';
import { asyncHandler } from '../../lib';
import { authenticate, validate } from '../../middleware';
import * as controller from './savedSearches.controller';
import { createSavedSearchSchema, savedSearchIdParams, updateSavedSearchSchema } from './savedSearches.schemas';

const router = Router();

router.use(authenticate);

router.get('/', asyncHandler(controller.list));
router.post('/', validate({ body: createSavedSearchSchema }), asyncHandler(controller.create));
router.get('/:id/count', validate({ params: savedSearchIdParams }), asyncHandler(controller.matchCount));
router.patch(
  '/:id',
  validate({ params: savedSearchIdParams, body: updateSavedSearchSchema }),
  asyncHandler(controller.update),
);
router.delete('/:id', validate({ params: savedSearchIdParams }), asyncHandler(controller.remove));

export default router;
