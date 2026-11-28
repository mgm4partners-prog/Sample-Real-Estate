import type { MortgageInput, MortgageResult, AmortizationRow, PropertySearchParams } from './types';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Standard fixed-rate amortization. Shared by server and client. */
export function calculateMortgage(input: MortgageInput): MortgageResult {
  const loanAmount = Math.max(0, input.homePrice - input.downPayment);
  const n = Math.max(1, Math.round(input.termYears * 12));
  const r = input.interestRate / 100 / 12;
  const pi = r === 0 ? loanAmount / n : (loanAmount * r) / (1 - Math.pow(1 + r, -n));

  const schedule: AmortizationRow[] = [];
  let balance = loanAmount;
  let totalInterest = 0;
  for (let month = 1; month <= n; month++) {
    const interest = balance * r;
    const principal = Math.min(balance, pi - interest);
    balance = Math.max(0, balance - principal);
    totalInterest += interest;
    schedule.push({
      month,
      payment: round2(principal + interest),
      principal: round2(principal),
      interest: round2(interest),
      balance: round2(balance),
    });
  }

  const monthlyTax = ((input.propertyTaxRate ?? 0) / 100) * input.homePrice / 12;
  const monthlyInsurance = (input.insuranceYearly ?? 0) / 12;
  const monthlyHoa = input.hoaMonthly ?? 0;

  return {
    loanAmount: round2(loanAmount),
    monthlyPrincipalAndInterest: round2(pi),
    monthlyTax: round2(monthlyTax),
    monthlyInsurance: round2(monthlyInsurance),
    monthlyHoa: round2(monthlyHoa),
    monthlyTotal: round2(pi + monthlyTax + monthlyInsurance + monthlyHoa),
    totalInterest: round2(totalInterest),
    totalPaid: round2(loanAmount + totalInterest),
    schedule,
  };
}

export function pricePerSqft(price: number, areaSqft: number): number | null {
  return areaSqft > 0 ? Math.round(price / areaSqft) : null;
}

/** Haversine distance in miles. */
export function distanceMiles(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 3958.8;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function passwordIssues(password: string): string[] {
  const issues: string[] = [];
  if (password.length < 8) issues.push('At least 8 characters');
  if (!/[A-Z]/.test(password)) issues.push('One uppercase letter');
  if (!/[a-z]/.test(password)) issues.push('One lowercase letter');
  if (!/\d/.test(password)) issues.push('One number');
  return issues;
}

/** Remove undefined/empty values so search params serialize cleanly. */
export function compactSearchParams(params: PropertySearchParams): PropertySearchParams {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value) && value.length === 0) continue;
    out[key] = value;
  }
  return out as PropertySearchParams;
}
