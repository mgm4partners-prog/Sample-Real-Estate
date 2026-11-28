import { Router } from 'express';
import { asyncHandler } from '../../lib';
import { authenticate, validate } from '../../middleware';
import * as controller from './messages.controller';
import {
  conversationIdParams,
  listConversationsQuery,
  listMessagesQuery,
  sendMessageSchema,
  startConversationSchema,
} from './messages.schemas';

/** Mounted at /conversations. */
const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listConversationsQuery }), asyncHandler(controller.conversations));
router.get('/unread-count', asyncHandler(controller.unreadCount));
router.post('/', validate({ body: startConversationSchema }), asyncHandler(controller.start));

router.get(
  '/:id/messages',
  validate({ params: conversationIdParams, query: listMessagesQuery }),
  asyncHandler(controller.messages),
);
router.post(
  '/:id/messages',
  validate({ params: conversationIdParams, body: sendMessageSchema }),
  asyncHandler(controller.send),
);
router.post('/:id/read', validate({ params: conversationIdParams }), asyncHandler(controller.markRead));

export default router;
