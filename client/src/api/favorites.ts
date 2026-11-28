import type { Favorite } from '@shared/types';
import { http, seg } from './http';

export const favorites = {
  list: (signal?: AbortSignal) => http.get<Favorite[]>('/favorites', { signal }),
  add: (propertyId: string) => http.post<Favorite>('/favorites', { propertyId }),
  remove: (propertyId: string) => http.delete(`/favorites/${seg(propertyId)}`),
};
