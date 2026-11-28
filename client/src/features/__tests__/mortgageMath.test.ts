import { describe, expect, it } from 'vitest';
import {
  amortizationSchedule,
  calculateMortgage,
  downPaymentPercent,
  estimatePmi,
  groupByYear,
  maxLoanForPayment,
  monthlyPayment,
  paymentSlices,
  roundCents,
} from '../mortgage/mortgageMath';

describe('monthlyPayment', () => {
  it('matches the standard amortization formula', () => {
    // $300k at 6% for 30 years is a well known $1,798.65/mo.
    expect(roundCents(monthlyPayment(300_000, 6, 30))).toBe(1798.65);
  });

  it('handles 15 year terms', () => {
    expect(roundCents(monthlyPayment(200_000, 5, 15))).toBe(1581.59);
  });

  it('divides evenly at 0% interest', () => {
    expect(monthlyPayment(120_000, 0, 10)).toBe(1000);
  });

  it('returns 0 for non-positive principal or term', () => {
    expect(monthlyPayment(0, 6, 30)).toBe(0);
    expect(monthlyPayment(-5, 6, 30)).toBe(0);
    expect(monthlyPayment(100_000, 6, 0)).toBe(0);
  });
});

describe('amortizationSchedule', () => {
  const schedule = amortizationSchedule(300_000, 6, 30);

  it('has one row per month', () => {
    expect(schedule).toHaveLength(360);
    expect(schedule[0].month).toBe(1);
    expect(schedule[359].month).toBe(360);
  });

  it('first month interest is balance * monthly rate', () => {
    expect(schedule[0].interest).toBe(1500);
    expect(schedule[0].principal).toBeCloseTo(298.65, 2);
  });

  it('pays the loan off exactly', () => {
    expect(schedule[schedule.length - 1].balance).toBe(0);
    const principalSum = schedule.reduce((s, r) => s + r.principal, 0);
    expect(principalSum).toBeCloseTo(300_000, 0);
  });

  it('balance decreases monotonically', () => {
    for (let i = 1; i < schedule.length; i++) {
      expect(schedule[i].balance).toBeLessThanOrEqual(schedule[i - 1].balance);
    }
  });

  it('returns empty for zero loan', () => {
    expect(amortizationSchedule(0, 6, 30)).toEqual([]);
  });
});

describe('groupByYear', () => {
  it('aggregates 12 months per year', () => {
    const years = groupByYear(amortizationSchedule(300_000, 6, 30));
    expect(years).toHaveLength(30);
    expect(years[0].year).toBe(1);
    expect(years[0].payment).toBeCloseTo(1798.65 * 12, 0);
    expect(years[29].balance).toBe(0);
  });

  it('handles partial final years', () => {
    const rows = amortizationSchedule(10_000, 5, 1.5);
    expect(groupByYear(rows)).toHaveLength(2);
  });
});

describe('calculateMortgage', () => {
  it('computes a full result with taxes, insurance and HOA', () => {
    const r = calculateMortgage({
      homePrice: 400_000,
      downPayment: 80_000,
      interestRate: 6.5,
      termYears: 30,
      propertyTaxRate: 1.2,
      insuranceYearly: 1200,
      hoaMonthly: 150,
    });
    expect(r.loanAmount).toBe(320_000);
    expect(r.monthlyPrincipalAndInterest).toBeCloseTo(2022.62, 2);
    expect(r.monthlyTax).toBe(400);
    expect(r.monthlyInsurance).toBe(100);
    expect(r.monthlyHoa).toBe(150);
    expect(r.monthlyTotal).toBeCloseTo(2672.62, 2);
    expect(r.totalPaid).toBeCloseTo(r.loanAmount + r.totalInterest, 0);
    expect(r.schedule).toHaveLength(360);
  });

  it('clamps down payment to the home price', () => {
    const r = calculateMortgage({ homePrice: 100_000, downPayment: 150_000, interestRate: 5, termYears: 30 });
    expect(r.loanAmount).toBe(0);
    expect(r.monthlyPrincipalAndInterest).toBe(0);
    expect(r.schedule).toEqual([]);
  });

  it('treats invalid numbers as zero', () => {
    const r = calculateMortgage({ homePrice: NaN, downPayment: 0, interestRate: 5, termYears: 30 });
    expect(r.loanAmount).toBe(0);
    expect(r.monthlyTotal).toBe(0);
  });
});

describe('helpers', () => {
  it('downPaymentPercent', () => {
    expect(downPaymentPercent(500_000, 100_000)).toBe(20);
    expect(downPaymentPercent(0, 100)).toBe(0);
    expect(downPaymentPercent(100, 500)).toBe(100);
  });

  it('estimatePmi only applies under 20% down', () => {
    expect(estimatePmi(500_000, 100_000)).toBe(0);
    expect(estimatePmi(500_000, 50_000)).toBe(187.5);
  });

  it('maxLoanForPayment inverts monthlyPayment', () => {
    const loan = maxLoanForPayment(1798.65, 6, 30);
    expect(loan).toBeCloseTo(300_000, -1);
    expect(maxLoanForPayment(1000, 0, 10)).toBe(120_000);
  });

  it('paymentSlices omits zero values', () => {
    const r = calculateMortgage({ homePrice: 300_000, downPayment: 60_000, interestRate: 6, termYears: 30 });
    const slices = paymentSlices(r);
    expect(slices.map((s) => s.key)).toEqual(['principalInterest']);
  });
});
