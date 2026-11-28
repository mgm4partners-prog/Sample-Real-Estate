import { Router } from 'express';
import { asyncHandler } from '../../lib';
import { authenticate, validate } from '../../middleware';
import * as controller from './notifications.controller';
import { listNotificationsQuery, notificationIdParams } from './notifications.schemas';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listNotificationsQuery }), asyncHandler(controller.list));
router.get('/unread-count', asyncHandler(controller.unreadCount));
router.post('/read-all', asyncHandler(controller.markAllRead));
router.post('/:id/read', validate({ params: notificationIdParams }), asyncHandler(controller.markRead));
router.delete('/:id', validate({ params: notificationIdParams }), asyncHandler(controller.remove));

export default router;
