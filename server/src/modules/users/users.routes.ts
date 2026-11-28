import { Router } from 'express';
import { asyncHandler } from '../../lib/asyncHandler';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../middleware/requireRole';
import { validate } from '../../middleware/validate';
import * as controller from './users.controller';
import {
  adminUpdateUserSchema,
  changePasswordSchema,
  listUsersQuerySchema,
  updateMeSchema,
  userIdParamsSchema,
} from './users.schemas';

const router = Router();

router.use(authenticate);

router.patch('/me', validate({ body: updateMeSchema }), asyncHandler(controller.updateMe));
router.post('/me/password', validate({ body: changePasswordSchema }), asyncHandler(controller.changePassword));

router.get('/', requireRole('admin'), validate({ query: listUsersQuerySchema }), asyncHandler(controller.list));
router.patch(
  '/:id',
  requireRole('admin'),
  validate({ params: userIdParamsSchema, body: adminUpdateUserSchema }),
  asyncHandler(controller.update),
);
router.delete('/:id', requireRole('admin'), validate({ params: userIdParamsSchema }), asyncHandler(controller.remove));

export default router;
