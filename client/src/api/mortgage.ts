import type { MortgageInput, MortgageResult } from '@shared/types';
import { http } from './http';

export const mortgage = {
  calculate: (input: MortgageInput, signal?: AbortSignal) =>
    http.post<MortgageResult>('/mortgage/calculate', input, { auth: false, signal }),
};
