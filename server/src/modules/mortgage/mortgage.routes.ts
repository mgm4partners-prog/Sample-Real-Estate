import { Router } from 'express';
import { asyncHandler } from '../../lib';
import { validate } from '../../middleware';
import * as controller from './mortgage.controller';
import { affordabilitySchema, calculateQuery, mortgageInputSchema } from './mortgage.schemas';

/** Public, stateless calculators. */
const router = Router();

router.post(
  '/calculate',
  validate({ body: mortgageInputSchema, query: calculateQuery }),
  asyncHandler(controller.calculate),
);
router.post('/affordability', validate({ body: affordabilitySchema }), asyncHandler(controller.affordability));

export default router;
