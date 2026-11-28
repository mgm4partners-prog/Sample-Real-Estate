import type { Inquiry, InquiryStatus, Paginated } from '@shared/types';
import { http, seg } from './http';

export interface InquiryInput {
  propertyId: string;
  name: string;
  email: string;
  phone?: string;
  message: string;
}

export interface InquiryListQuery {
  page?: number;
  pageSize?: number;
  status?: InquiryStatus;
}

export const inquiries = {
  create: (input: InquiryInput) => http.post<Inquiry>('/inquiries', input),
  listForAgent: (query: InquiryListQuery = {}, signal?: AbortSignal) =>
    http.get<Paginated<Inquiry>>('/inquiries', { query: { ...query }, signal }),
  updateStatus: (id: string, status: InquiryStatus) => http.patch<Inquiry>(`/inquiries/${seg(id)}`, { status }),
};
