import type { PropertySearchParams, SavedSearch } from '@shared/types';
import { http, seg } from './http';

export interface SavedSearchInput {
  name: string;
  params: PropertySearchParams;
  alertsEnabled?: boolean;
}

export const savedSearches = {
  list: (signal?: AbortSignal) => http.get<SavedSearch[]>('/saved-searches', { signal }),
  create: (input: SavedSearchInput) => http.post<SavedSearch>('/saved-searches', input),
  update: (id: string, patch: Partial<SavedSearchInput>) =>
    http.patch<SavedSearch>(`/saved-searches/${seg(id)}`, patch),
  remove: (id: string) => http.delete(`/saved-searches/${seg(id)}`),
};
