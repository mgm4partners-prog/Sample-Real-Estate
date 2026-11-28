import type { AmortizationRow, MortgageInput, MortgageResult } from '@shared';

/**
 * Pure, dependency-free mortgage math. Mirrors the server's /mortgage/calculate
 * endpoint so the calculator can respond instantly while typing.
 */

export const DEFAULT_MORTGAGE_INPUT: Required<MortgageInput> = {
  homePrice: 450_000,
  downPayment: 90_000,
  interestRate: 6.5,
  termYears: 30,
  propertyTaxRate: 1.1,
  insuranceYearly: 1_400,
  hoaMonthly: 0,
};

export const TERM_OPTIONS = [10, 15, 20, 25, 30] as const;

/** Round to cents, avoiding floating point drift like 0.1 + 0.2. */
export function roundCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function finiteOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Standard fixed-rate amortized monthly payment.
 * P * r / (1 - (1 + r)^-n). Handles the 0% interest edge case.
 */
export function monthlyPayment(principal: number, annualRatePct: number, termYears: number): number {
  const n = Math.round(termYears * 12);
  if (principal <= 0 || n <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r <= 0) return principal / n;
  return (principal * r) / (1 - Math.pow(1 + r, -n));
}

/** Full month-by-month amortization schedule. Final payment absorbs rounding. */
export function amortizationSchedule(
  principal: number,
  annualRatePct: number,
  termYears: number,
): AmortizationRow[] {
  const n = Math.round(termYears * 12);
  if (principal <= 0 || n <= 0) return [];
  const r = Math.max(0, annualRatePct) / 100 / 12;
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
      payment: roundCents(pay),
      principal: roundCents(principalPart),
      interest: roundCents(interest),
      balance: roundCents(balance),
    });
    if (balance <= 0) break;
  }
  return rows;
}

export interface YearlyAmortizationRow {
  year: number;
  payment: number;
  principal: number;
  interest: number;
  balance: number;
}

/** Collapse a monthly schedule into yearly totals (balance = end of year). */
export function groupByYear(schedule: AmortizationRow[]): YearlyAmortizationRow[] {
  const years: YearlyAmortizationRow[] = [];
  for (const row of schedule) {
    const year = Math.ceil(row.month / 12);
    let bucket = years[year - 1];
    if (!bucket) {
      bucket = { year, payment: 0, principal: 0, interest: 0, balance: row.balance };
      years[year - 1] = bucket;
    }
    bucket.payment += row.payment;
    bucket.principal += row.principal;
    bucket.interest += row.interest;
    bucket.balance = row.balance;
  }
  return years.map((y) => ({
    ...y,
    payment: roundCents(y.payment),
    principal: roundCents(y.principal),
    interest: roundCents(y.interest),
  }));
}

/** Compute the full MortgageResult client-side. */
export function calculateMortgage(input: MortgageInput): MortgageResult {
  const homePrice = Math.max(0, finiteOr(input.homePrice, 0));
  const downPayment = Math.min(homePrice, Math.max(0, finiteOr(input.downPayment, 0)));
  const rate = Math.max(0, finiteOr(input.interestRate, 0));
  const termYears = Math.max(0, finiteOr(input.termYears, 30));
  const loanAmount = homePrice - downPayment;

  const schedule = amortizationSchedule(loanAmount, rate, termYears);
  const pAndI = monthlyPayment(loanAmount, rate, termYears);
  const monthlyTax = (homePrice * Math.max(0, finiteOr(input.propertyTaxRate, 0))) / 100 / 12;
  const monthlyInsurance = Math.max(0, finiteOr(input.insuranceYearly, 0)) / 12;
  const monthlyHoa = Math.max(0, finiteOr(input.hoaMonthly, 0));
  const totalInterest = schedule.reduce((sum, r) => sum + r.interest, 0);
  const totalPaid = schedule.reduce((sum, r) => sum + r.payment, 0);

  return {
    loanAmount: roundCents(loanAmount),
    monthlyPrincipalAndInterest: roundCents(pAndI),
    monthlyTax: roundCents(monthlyTax),
    monthlyInsurance: roundCents(monthlyInsurance),
    monthlyHoa: roundCents(monthlyHoa),
    monthlyTotal: roundCents(pAndI + monthlyTax + monthlyInsurance + monthlyHoa),
    totalInterest: roundCents(totalInterest),
    totalPaid: roundCents(totalPaid),
    schedule,
  };
}

/** Down payment as a percentage of the home price (0-100). */
export function downPaymentPercent(homePrice: number, downPayment: number): number {
  if (homePrice <= 0) return 0;
  return Math.min(100, Math.max(0, (downPayment / homePrice) * 100));
}

/** Monthly PMI estimate (0.5%/yr of loan) when down payment is below 20%. */
export function estimatePmi(homePrice: number, downPayment: number, annualPmiRate = 0.5): number {
  if (downPaymentPercent(homePrice, downPayment) >= 20) return 0;
  const loan = Math.max(0, homePrice - downPayment);
  return roundCents((loan * annualPmiRate) / 100 / 12);
}

/**
 * Inverse calculation: the maximum loan affordable for a given monthly
 * P&I budget. Useful for "how much house can I afford".
 */
export function maxLoanForPayment(monthlyBudget: number, annualRatePct: number, termYears: number): number {
  const n = Math.round(termYears * 12);
  if (monthlyBudget <= 0 || n <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r <= 0) return roundCents(monthlyBudget * n);
  return roundCents((monthlyBudget * (1 - Math.pow(1 + r, -n))) / r);
}

export interface PaymentSlice {
  key: 'principalInterest' | 'tax' | 'insurance' | 'hoa';
  label: string;
  value: number;
}

/** Breakdown slices for the donut chart, zero-valued slices omitted. */
export function paymentSlices(result: MortgageResult): PaymentSlice[] {
  const slices: PaymentSlice[] = [
    { key: 'principalInterest', label: 'Principal & interest', value: result.monthlyPrincipalAndInterest },
    { key: 'tax', label: 'Property tax', value: result.monthlyTax },
    { key: 'insurance', label: 'Home insurance', value: result.monthlyInsurance },
    { key: 'hoa', label: 'HOA fees', value: result.monthlyHoa },
  ];
  return slices.filter((s) => s.value > 0);
}
