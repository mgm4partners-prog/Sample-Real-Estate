import type { Request, Response } from 'express';
import { HttpError } from '../../lib';
import {
  MortgageInputError,
  calculateMortgage,
  maxLoanForPayment,
  round2,
  yearlySummary,
} from './mortgage.calculator';
import type { AffordabilityBody, CalculateQuery, MortgageInputBody } from './mortgage.schemas';

function withInputErrors<T>(fn: () => T): T {
  try {
    return fn();
  } catch (err) {
    if (err instanceof MortgageInputError) throw HttpError.badRequest(err.message);
    throw err;
  }
}

export async function calculate(req: Request, res: Response): Promise<void> {
  const input = req.body as MortgageInputBody;
  const { schedule } = req.query as unknown as CalculateQuery;
  const result = withInputErrors(() => calculateMortgage(input));

  // Pure computation: safe for shared caches for a short while.
  res.set('Cache-Control', 'public, max-age=300');
  if (schedule === 'monthly') {
    res.json(result);
    return;
  }
  res.json({
    ...result,
    schedule: [],
    ...(schedule === 'yearly' ? { yearly: yearlySummary(result.schedule) } : {}),
  });
}

export async function affordability(req: Request, res: Response): Promise<void> {
  const input = req.body as AffordabilityBody;
  const maxLoan = withInputErrors(() => maxLoanForPayment(input.monthlyBudget, input.interestRate, input.termYears));
  res.set('Cache-Control', 'public, max-age=300');
  res.json({
    maxLoan,
    maxHomePrice: round2(maxLoan + input.downPayment),
    monthlyBudget: input.monthlyBudget,
  });
}
