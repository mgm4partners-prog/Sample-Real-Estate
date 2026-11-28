import { z } from 'zod';

const money = (max: number) => z.coerce.number().finite().min(0).max(max);

export const mortgageInputSchema = z
  .object({
    homePrice: money(1_000_000_000).positive('homePrice must be positive'),
    downPayment: money(1_000_000_000),
    interestRate: z.coerce.number().finite().min(0).max(50),
    termYears: z.coerce.number().int().min(1).max(50),
    propertyTaxRate: z.coerce.number().finite().min(0).max(20).optional(),
    insuranceYearly: money(10_000_000).optional(),
    hoaMonthly: money(1_000_000).optional(),
  })
  .refine((v) => v.downPayment <= v.homePrice, {
    message: 'downPayment cannot exceed homePrice',
    path: ['downPayment'],
  });

export const calculateQuery = z.object({
  /** `monthly` (default) returns the full schedule; `yearly` aggregates it; `none` omits it. */
  schedule: z.enum(['monthly', 'yearly', 'none']).default('monthly'),
});

export const affordabilitySchema = z.object({
  monthlyBudget: money(10_000_000).positive(),
  interestRate: z.coerce.number().finite().min(0).max(50),
  termYears: z.coerce.number().int().min(1).max(50),
  downPayment: money(1_000_000_000).default(0),
});

export type MortgageInputBody = z.infer<typeof mortgageInputSchema>;
export type CalculateQuery = z.infer<typeof calculateQuery>;
export type AffordabilityBody = z.infer<typeof affordabilitySchema>;
