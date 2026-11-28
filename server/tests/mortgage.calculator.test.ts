import { describe, expect, it } from 'vitest';
import {
  MortgageInputError,
  amortizationSchedule,
  calculateMortgage,
  maxLoanForPayment,
  monthlyPayment,
  round2,
  validateMortgageInput,
  yearlySummary,
} from '../src/modules/mortgage/mortgage.calculator';

describe('round2', () => {
  it('rounds to cents', () => {
    expect(round2(2.345678)).toBe(2.35);
    expect(round2(2.344)).toBe(2.34);
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(round2(-3.456)).toBe(-3.46);
  });
});

describe('monthlyPayment', () => {
  it('matches the standard amortization formula for known loans', () => {
    expect(round2(monthlyPayment(300_000, 6, 30))).toBe(1798.65);
    expect(round2(monthlyPayment(200_000, 5, 15))).toBe(1581.59);
  });

  it('divides evenly when the interest rate is zero', () => {
    expect(monthlyPayment(360_000, 0, 30)).toBe(1000);
  });

  it('returns 0 for an empty loan or zero term', () => {
    expect(monthlyPayment(0, 6, 30)).toBe(0);
    expect(monthlyPayment(100_000, 6, 0)).toBe(0);
  });
});

describe('amortizationSchedule', () => {
  const schedule = amortizationSchedule(300_000, 6, 30);

  it('has one row per month and ends at a zero balance', () => {
    expect(schedule).toHaveLength(360);
    expect(schedule[0].month).toBe(1);
    expect(schedule[359].balance).toBe(0);
  });

  it('starts interest-heavy and ends principal-heavy', () => {
    expect(schedule[0].interest).toBe(1500);
    expect(schedule[0].principal).toBe(298.65);
    expect(schedule[359].principal).toBeGreaterThan(schedule[359].interest);
  });

  it('repays the full principal (within rounding)', () => {
    const principal = schedule.reduce((sum, r) => sum + r.principal, 0);
    expect(principal).toBeCloseTo(300_000, 0);
  });

  it('has monotonically decreasing balances', () => {
    for (let i = 1; i < schedule.length; i++) {
      expect(schedule[i].balance).toBeLessThanOrEqual(schedule[i - 1].balance);
    }
  });

  it('returns an empty schedule for a zero principal', () => {
    expect(amortizationSchedule(0, 5, 30)).toEqual([]);
  });

  it('handles a zero interest rate', () => {
    const flat = amortizationSchedule(12_000, 0, 1);
    expect(flat).toHaveLength(12);
    expect(flat.every((r) => r.interest === 0 && r.payment === 1000)).toBe(true);
    expect(flat[11].balance).toBe(0);
  });
});

describe('validateMortgageInput', () => {
  const base = { homePrice: 400_000, downPayment: 80_000, interestRate: 6.5, termYears: 30 };

  it('accepts a sensible input', () => {
    expect(() => validateMortgageInput(base)).not.toThrow();
  });

  it.each([
    [{ homePrice: 0 }, 'homePrice'],
    [{ downPayment: -1 }, 'downPayment'],
    [{ downPayment: 500_000 }, 'exceed'],
    [{ interestRate: 51 }, 'interestRate'],
    [{ termYears: 0 }, 'termYears'],
    [{ propertyTaxRate: 25 }, 'propertyTaxRate'],
    [{ insuranceYearly: -10 }, 'insuranceYearly'],
    [{ hoaMonthly: -5 }, 'hoaMonthly'],
  ])('rejects %o', (patch, fragment) => {
    expect(() => validateMortgageInput({ ...base, ...patch })).toThrow(MortgageInputError);
    expect(() => validateMortgageInput({ ...base, ...patch })).toThrow(new RegExp(fragment));
  });
});

describe('calculateMortgage', () => {
  it('combines P&I with tax, insurance and HOA', () => {
    const result = calculateMortgage({
      homePrice: 400_000,
      downPayment: 100_000,
      interestRate: 6,
      termYears: 30,
      propertyTaxRate: 1.2,
      insuranceYearly: 1_200,
      hoaMonthly: 50,
    });
    expect(result.loanAmount).toBe(300_000);
    expect(result.monthlyPrincipalAndInterest).toBe(1798.65);
    expect(result.monthlyTax).toBe(400);
    expect(result.monthlyInsurance).toBe(100);
    expect(result.monthlyHoa).toBe(50);
    expect(result.monthlyTotal).toBe(2348.65);
    expect(result.schedule).toHaveLength(360);
    expect(result.totalInterest).toBeGreaterThan(347_000);
    expect(result.totalInterest).toBeLessThan(348_000);
    // totalPaid = all P&I payments + escrow/HOA over the life of the loan.
    expect(result.totalPaid).toBeCloseTo(300_000 + result.totalInterest + 550 * 360, -1);
  });

  it('omits optional costs when not provided', () => {
    const result = calculateMortgage({ homePrice: 250_000, downPayment: 50_000, interestRate: 0, termYears: 20 });
    expect(result.monthlyPrincipalAndInterest).toBeCloseTo(833.33, 2);
    expect(result.monthlyTax).toBe(0);
    expect(result.monthlyInsurance).toBe(0);
    expect(result.monthlyHoa).toBe(0);
    expect(result.totalInterest).toBe(0);
  });

  it('produces an empty schedule for a cash purchase', () => {
    const result = calculateMortgage({ homePrice: 250_000, downPayment: 250_000, interestRate: 6, termYears: 30 });
    expect(result.loanAmount).toBe(0);
    expect(result.monthlyPrincipalAndInterest).toBe(0);
    expect(result.schedule).toEqual([]);
  });

  it('throws MortgageInputError on invalid input', () => {
    expect(() => calculateMortgage({ homePrice: 100, downPayment: 200, interestRate: 5, termYears: 30 })).toThrow(
      MortgageInputError,
    );
  });
});

describe('yearlySummary', () => {
  it('aggregates 12 months per year and carries the year-end balance', () => {
    const schedule = amortizationSchedule(300_000, 6, 30);
    const years = yearlySummary(schedule);
    expect(years).toHaveLength(30);
    expect(years[0].year).toBe(1);
    expect(years[0].balance).toBe(schedule[11].balance);
    const firstYearInterest = schedule.slice(0, 12).reduce((s, r) => s + r.interest, 0);
    expect(years[0].interest).toBeCloseTo(firstYearInterest, 1);
    expect(years[29].balance).toBe(0);
  });
});

describe('maxLoanForPayment', () => {
  it('inverts monthlyPayment', () => {
    expect(maxLoanForPayment(1798.65, 6, 30)).toBeCloseTo(300_000, -1);
  });

  it('handles zero interest', () => {
    expect(maxLoanForPayment(1000, 0, 30)).toBe(360_000);
  });

  it('returns 0 for a non-positive budget', () => {
    expect(maxLoanForPayment(0, 6, 30)).toBe(0);
  });
});
