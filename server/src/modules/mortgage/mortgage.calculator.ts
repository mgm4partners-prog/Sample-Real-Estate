import type { AmortizationRow, MortgageInput, MortgageResult } from '@estatehub/shared';

/**
 * Pure mortgage math. No I/O so it can be unit tested and reused by the client
 * if ever needed. All monetary outputs are rounded to cents; internal balances
 * are carried at full precision to avoid drift across long schedules.
 */

export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

export class MortgageInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MortgageInputError';
  }
}

/** Monthly principal & interest payment for a fully amortizing fixed-rate loan. */
export function monthlyPayment(principal: number, annualRatePct: number, termYears: number): number {
  const n = Math.round(termYears * 12);
  if (principal <= 0 || n <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return principal / n;
  const factor = Math.pow(1 + r, n);
  return (principal * r * factor) / (factor - 1);
}

export function validateMortgageInput(input: MortgageInput): void {
  const { homePrice, downPayment, interestRate, termYears } = input;
  if (!Number.isFinite(homePrice) || homePrice <= 0) throw new MortgageInputError('homePrice must be positive');
  if (!Number.isFinite(downPayment) || downPayment < 0) throw new MortgageInputError('downPayment cannot be negative');
  if (downPayment > homePrice) throw new MortgageInputError('downPayment cannot exceed homePrice');
  if (!Number.isFinite(interestRate) || interestRate < 0 || interestRate > 50) {
    throw new MortgageInputError('interestRate must be between 0 and 50');
  }
  if (!Number.isFinite(termYears) || termYears <= 0 || termYears > 50) {
    throw new MortgageInputError('termYears must be between 1 and 50');
  }
  if (input.propertyTaxRate !== undefined && (input.propertyTaxRate < 0 || input.propertyTaxRate > 20)) {
    throw new MortgageInputError('propertyTaxRate must be between 0 and 20');
  }
  if (input.insuranceYearly !== undefined && input.insuranceYearly < 0) {
    throw new MortgageInputError('insuranceYearly cannot be negative');
  }
  if (input.hoaMonthly !== undefined && input.hoaMonthly < 0) {
    throw new MortgageInputError('hoaMonthly cannot be negative');
  }
}

/** Builds the month-by-month amortization schedule. The final row absorbs rounding so balance ends at 0. */
export function amortizationSchedule(principal: number, annualRatePct: number, termYears: number): AmortizationRow[] {
  const n = Math.round(termYears * 12);
  if (principal <= 0 || n <= 0) return [];
  const r = annualRatePct / 100 / 12;
  const payment = monthlyPayment(principal, annualRatePct, termYears);
  const rows: AmortizationRow[] = [];
  let balance = principal;

  for (let month = 1; month <= n; month++) {
    const interest = balance * r;
    let principalPart = payment - interest;
    let pay = payment;
    if (month === n || principalPart > balance) {
      principalPart = balance;
      pay = principalPart + interest;
    }
    balance = Math.max(0, balance - principalPart);
    rows.push({
      month,
      payment: round2(pay),
      principal: round2(principalPart),
      interest: round2(interest),
      balance: round2(balance),
    });
    if (balance === 0) break;
  }
  return rows;
}

export function calculateMortgage(input: MortgageInput): MortgageResult {
  validateMortgageInput(input);
  const loanAmount = input.homePrice - input.downPayment;
  const pi = monthlyPayment(loanAmount, input.interestRate, input.termYears);
  const schedule = amortizationSchedule(loanAmount, input.interestRate, input.termYears);

  const monthlyTax = ((input.propertyTaxRate ?? 0) / 100) * input.homePrice / 12;
  const monthlyInsurance = (input.insuranceYearly ?? 0) / 12;
  const monthlyHoa = input.hoaMonthly ?? 0;

  const totalPrincipalAndInterest = schedule.reduce((sum, row) => sum + row.payment, 0);
  const totalInterest = schedule.reduce((sum, row) => sum + row.interest, 0);
  const months = schedule.length;

  return {
    loanAmount: round2(loanAmount),
    monthlyPrincipalAndInterest: round2(pi),
    monthlyTax: round2(monthlyTax),
    monthlyInsurance: round2(monthlyInsurance),
    monthlyHoa: round2(monthlyHoa),
    monthlyTotal: round2(pi + monthlyTax + monthlyInsurance + monthlyHoa),
    totalInterest: round2(totalInterest),
    totalPaid: round2(totalPrincipalAndInterest + (monthlyTax + monthlyInsurance + monthlyHoa) * months),
    schedule,
  };
}

/** Aggregates a schedule into yearly totals (handy for charts). */
export function yearlySummary(schedule: AmortizationRow[]): Array<{ year: number; principal: number; interest: number; balance: number }> {
  const out: Array<{ year: number; principal: number; interest: number; balance: number }> = [];
  for (const row of schedule) {
    const year = Math.ceil(row.month / 12);
    let bucket = out[year - 1];
    if (!bucket) {
      bucket = { year, principal: 0, interest: 0, balance: row.balance };
      out[year - 1] = bucket;
    }
    bucket.principal = round2(bucket.principal + row.principal);
    bucket.interest = round2(bucket.interest + row.interest);
    bucket.balance = row.balance;
  }
  return out;
}

/** Maximum home price affordable for a target monthly P&I budget. */
export function maxLoanForPayment(monthlyBudget: number, annualRatePct: number, termYears: number): number {
  const n = Math.round(termYears * 12);
  if (monthlyBudget <= 0 || n <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return round2(monthlyBudget * n);
  return round2((monthlyBudget * (Math.pow(1 + r, n) - 1)) / (r * Math.pow(1 + r, n)));
}
