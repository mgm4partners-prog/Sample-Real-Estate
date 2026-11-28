import { Router } from 'express';
import adminRoutes from './modules/admin/admin.routes';
import agentsRoutes from './modules/agents/agents.routes';
import appointmentsRoutes from './modules/appointments/appointments.routes';
import authRoutes from './modules/auth/auth.routes';
import favoritesRoutes from './modules/favorites/favorites.routes';
import inquiriesRoutes from './modules/inquiries/inquiries.routes';
import messagesRoutes from './modules/messages/messages.routes';
import mortgageRoutes from './modules/mortgage/mortgage.routes';
import notificationsRoutes from './modules/notifications/notifications.routes';
import propertiesRoutes from './modules/properties/properties.routes';
import savedSearchesRoutes from './modules/savedSearches/savedSearches.routes';
import uploadsRoutes from './modules/uploads/uploads.routes';
import usersRoutes from './modules/users/users.routes';

/** Mount table for /api/v1 — paths follow ENDPOINTS in @estatehub/shared. */
export const routeTable: ReadonlyArray<readonly [path: string, router: Router]> = [
  ['/auth', authRoutes],
  ['/users', usersRoutes],
  ['/uploads', uploadsRoutes],
  ['/properties', propertiesRoutes],
  ['/favorites', favoritesRoutes],
  ['/saved-searches', savedSearchesRoutes],
  ['/inquiries', inquiriesRoutes],
  ['/appointments', appointmentsRoutes],
  ['/conversations', messagesRoutes],
  ['/agents', agentsRoutes],
  ['/notifications', notificationsRoutes],
  ['/mortgage', mortgageRoutes],
  ['/admin', adminRoutes],
];

export function buildApiRouter(): Router {
  const api = Router();
  for (const [path, router] of routeTable) api.use(path, router);
  return api;
}
