import type {
  ListingStatus,
  Paginated,
  Property,
  PropertyInput,
  PropertySearchParams,
} from '@shared/types';
import { http, seg } from './http';

/** Flattens bounds to "north,south,east,west" and keeps arrays for comma-joining. */
function toQuery(params: PropertySearchParams): Record<string, unknown> {
  const { bounds, ...rest } = params;
  return {
    ...rest,
    bounds: bounds ? [bounds.north, bounds.south, bounds.east, bounds.west] : undefined,
  };
}

export interface MyListingsQuery {
  page?: number;
  pageSize?: number;
  status?: ListingStatus;
}

export const properties = {
  search: (params: PropertySearchParams = {}, signal?: AbortSignal) =>
    http.get<Paginated<Property>>('/properties', { query: toQuery(params), signal }),
  featured: (signal?: AbortSignal) => http.get<Property[]>('/properties/featured', { signal }),
  get: (idOrSlug: string, signal?: AbortSignal) => http.get<Property>(`/properties/${seg(idOrSlug)}`, { signal }),
  similar: (id: string, signal?: AbortSignal) => http.get<Property[]>(`/properties/${seg(id)}/similar`, { signal }),
  create: (input: PropertyInput) => http.post<Property>('/properties', input),
  update: (id: string, patch: Partial<PropertyInput>) => http.patch<Property>(`/properties/${seg(id)}`, patch),
  remove: (id: string) => http.delete(`/properties/${seg(id)}`),
  setStatus: (id: string, status: ListingStatus) =>
    http.post<Property>(`/properties/${seg(id)}/status`, { status }),
  mine: (query: MyListingsQuery = {}, signal?: AbortSignal) =>
    http.get<Paginated<Property>>('/properties/mine', { query: { ...query }, signal }),
};
