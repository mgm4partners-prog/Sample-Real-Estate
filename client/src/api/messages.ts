import type { Conversation, Message } from '@shared/types';
import { http, seg } from './http';

export interface StartConversationInput {
  recipientId: string;
  propertyId?: string;
  body: string;
}

export const messages = {
  conversations: (signal?: AbortSignal) => http.get<Conversation[]>('/conversations', { signal }),
  start: (input: StartConversationInput) => http.post<Conversation>('/conversations', input),
  /** `before`: ISO timestamp or message id cursor for loading older messages. */
  list: (conversationId: string, query: { before?: string } = {}, signal?: AbortSignal) =>
    http.get<Message[]>(`/conversations/${seg(conversationId)}/messages`, { query: { ...query }, signal }),
  send: (conversationId: string, body: string) =>
    http.post<Message>(`/conversations/${seg(conversationId)}/messages`, { body }),
  markRead: (conversationId: string) => http.post<void>(`/conversations/${seg(conversationId)}/read`),
};
