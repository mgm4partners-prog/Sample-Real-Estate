import { auth } from './auth';
import { users } from './users';
import { properties } from './properties';
import { favorites } from './favorites';
import { savedSearches } from './savedSearches';
import { inquiries } from './inquiries';
import { appointments } from './appointments';
import { messages } from './messages';
import { agents } from './agents';
import { notifications } from './notifications';
import { mortgage } from './mortgage';
import { admin } from './admin';
import { uploads } from './uploads';

/** Typed API client: `api.properties.search(params)`, `api.auth.login(...)`, ... */
export const api = {
  auth,
  users,
  properties,
  favorites,
  savedSearches,
  inquiries,
  appointments,
  messages,
  agents,
  notifications,
  mortgage,
  admin,
  uploads,
};

export type Api = typeof api;

export {
  ApiError,
  API_BASE_URL,
  getErrorMessage,
  getFieldErrors,
  http,
  isAbortError,
  isApiError,
  onSessionExpired,
  refreshAccessToken,
  request,
  tokenStorage,
} from './http';
export type { RequestOptions } from './http';
export type { RegisterInput, LoginInput } from './auth';
export type { UserListQuery, UserPatch } from './users';
export type { MyListingsQuery } from './properties';
export type { SavedSearchInput } from './savedSearches';
export type { InquiryInput, InquiryListQuery } from './inquiries';
export type { AppointmentInput, AppointmentPatch } from './appointments';
export type { StartConversationInput } from './messages';
export type { AgentListQuery, AgentProfileInput } from './agents';
export { ACCEPTED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from './uploads';
