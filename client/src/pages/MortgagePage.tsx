import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { MortgageInput, MortgageResult } from '@shared';
import { Button, Input, Tabs } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { ROUTES } from '@/App';
import { useDebounce, useLocalStorage } from '@/hooks';
import {
  AmortizationTable,
  DEFAULT_MORTGAGE_INPUT,
  MortgageCalculator,
  calculateMortgage,
  maxLoanForPayment,
  normalizeMortgageInput,
  type FullMortgageInput,
} from '@/features/mortgage';
import { formatCurrency, formatPercent } from '@/utils/format';
import '@/styles/features.css';

const STORAGE_KEY = 'estatehub.mortgage';
/** Common lender guideline: total housing + debt payments up to 36% of gross income. */
export const DEFAULT_DTI = 36;

type TabId = 'schedule' | 'afford' | 'glossary';

export interface AffordabilityInput {
  annualIncome: number;
  monthlyDebts: number;
  dtiPercent: number;
  downPayment: number;
  interestRate: number;
  termYears: number;
  /** Non-P&I monthly costs as a fraction of home price per year (tax + insurance). */
  carryingRatePct: number;
}

export interface AffordabilityResult {
  maxMonthlyHousing: number;
  maxHomePrice: number;
  maxLoan: number;
}

/**
 * Max home price where P&I + tax/insurance fit inside the DTI budget.
 * Solves price = loan(budget - carry(price)) + down by fixed-point iteration,
 * which converges quickly because carry is a small fraction of price.
 */
export function estimateAffordability(a: AffordabilityInput): AffordabilityResult {
  const maxMonthlyHousing = Math.max(0, (a.annualIncome / 12) * (a.dtiPercent / 100) - a.monthlyDebts);
  let price = a.downPayment;
  let loan = 0;
  for (let i = 0; i < 30; i++) {
    const carry = (price * a.carryingRatePct) / 100 / 12;
    loan = maxLoanForPayment(Math.max(0, maxMonthlyHousing - carry), a.interestRate, a.termYears);
    const next = loan + a.downPayment;
    if (Math.abs(next - price) < 1) {
      price = next;
      break;
    }
    price = next;
  }
  return { maxMonthlyHousing, maxHomePrice: Math.max(0, Math.round(price)), maxLoan: Math.round(loan) };
}

const GLOSSARY: Array<{ term: string; definition: string }> = [
  { term: 'Principal', definition: 'The amount you borrow. Each payment pays down part of it, so it shrinks over time.' },
  { term: 'Interest', definition: 'What the lender charges to borrow. Early payments are mostly interest; later ones mostly principal.' },
  { term: 'Amortization', definition: 'The schedule of payments that pays off a loan in full by the end of its term.' },
  { term: 'PMI', definition: 'Private mortgage insurance. Usually required with less than 20% down and removable once you reach 20% equity.' },
  { term: 'Escrow', definition: 'An account your lender uses to pay property taxes and insurance on your behalf, funded by your monthly payment.' },
  { term: 'DTI', definition: 'Debt-to-income ratio: monthly debt payments divided by gross monthly income. Lenders typically look for 36–43% or less.' },
  { term: 'HOA dues', definition: 'Fees paid to a homeowners association for shared amenities and maintenance. Common with condos and townhomes.' },
];

function readStoredInput(raw: unknown): Partial<MortgageInput> {
  if (!raw || typeof raw !== 'object') return {};
  return raw as Partial<MortgageInput>;
}

export default function MortgagePage() {
  const [searchParams] = useSearchParams();
  const [stored, setStored] = useLocalStorage<Partial<MortgageInput>>(STORAGE_KEY, {});
  const priceParam = Number(searchParams.get('price'));
  const fromListing = Number.isFinite(priceParam) && priceParam > 0;

  // Resolve starting values once: a ?price= link wins over remembered values.
  const startingInput = (remembered: Partial<MortgageInput>): FullMortgageInput => {
    const base = normalizeMortgageInput(remembered);
    if (!fromListing) return base;
    return normalizeMortgageInput({ ...base, homePrice: priceParam, downPayment: Math.round(priceParam * 0.2) });
  };
  const [initial, setInitial] = useState<FullMortgageInput>(() => startingInput(readStoredInput(stored)));
  const [resetKey, setResetKey] = useState(0);

  const [input, setInput] = useState<FullMortgageInput>(initial);
  const [result, setResult] = useState<MortgageResult>(() => calculateMortgage(initial));
  const [tab, setTab] = useState<TabId>('schedule');
  const debouncedSchedule = useDebounce(result.schedule, 250);

  const [income, setIncome] = useState(120_000);
  const [debts, setDebts] = useState(500);
  const [dti, setDti] = useState(DEFAULT_DTI);

  const affordability = useMemo(
    () =>
      estimateAffordability({
        annualIncome: income,
        monthlyDebts: debts,
        dtiPercent: dti,
        downPayment: input.downPayment,
        interestRate: input.interestRate,
        termYears: input.termYears,
        carryingRatePct: input.propertyTaxRate + (input.homePrice > 0 ? (input.insuranceYearly / input.homePrice) * 100 : 0),
      }),
    [income, debts, dti, input],
  );

  const onCalculatorChange = (next: FullMortgageInput, nextResult: MortgageResult) => {
    setInput(next);
    setResult(nextResult);
    setStored(next);
  };

  const reset = () => {
    const fresh = startingInput({});
    setStored({});
    setInitial(fresh);
    setInput(fresh);
    setResult(calculateMortgage(fresh));
    setResetKey((k) => k + 1);
  };

  const num = (v: string) => {
    const n = Number(v.replace(/[^\d.]/g, ''));
    return Number.isFinite(n) ? n : 0;
  };

  const tabs = [
    { id: 'schedule', label: 'Amortization schedule' },
    { id: 'afford', label: 'How much can I afford?' },
    { id: 'glossary', label: 'Glossary' },
  ];

  return (
    <PageContainer
      title="Mortgage calculator"
      subtitle="Estimate your monthly payment, see how your loan is paid off, and find a price range that fits."
      breadcrumbs={[{ label: 'Home', to: ROUTES.home }, { label: 'Mortgage calculator' }]}
      actions={
        <Button variant="ghost" size="sm" onClick={reset}>
          Reset to defaults
        </Button>
      }
    >
      <div className="mortgage-page">
        {fromListing && (
          <p className="mortgage-page__context text-sm text-muted">
            Using the listing price of {formatCurrency(priceParam, { maximumFractionDigits: 0 })} with 20% down.
          </p>
        )}

        <div className="surface mortgage-page__calculator">
          <MortgageCalculator key={resetKey} defaultValue={initial} onChange={onCalculatorChange} />
        </div>

        <div className="mortgage-page__tabs">
          <Tabs items={tabs} value={tab} onChange={(id) => setTab(id as TabId)} variant="line" />

          {tab === 'schedule' && (
            <section className="mortgage-page__panel" aria-label="Amortization schedule">
              <AmortizationTable schedule={debouncedSchedule} />
            </section>
          )}

          {tab === 'afford' && (
            <section className="mortgage-page__panel mortgage-page__afford" aria-label="Affordability">
              <div className="mortgage-page__afford-form">
                <Input
                  label="Annual household income"
                  inputMode="numeric"
                  value={income.toLocaleString('en-US')}
                  onChange={(e) => setIncome(num(e.target.value))}
                />
                <Input
                  label="Monthly debt payments"
                  hint="Car loans, student loans, minimum card payments"
                  inputMode="numeric"
                  value={debts.toLocaleString('en-US')}
                  onChange={(e) => setDebts(num(e.target.value))}
                />
                <div className="field">
                  <label className="field__label" htmlFor="dti-range">
                    Debt-to-income limit: <strong>{formatPercent(dti, 0)}</strong>
                  </label>
                  <input
                    id="dti-range"
                    type="range"
                    min={25}
                    max={50}
                    step={1}
                    value={dti}
                    onChange={(e) => setDti(Number(e.target.value))}
                    className="mortgage-calc__slider"
                  />
                  <span className="field__hint">Conservative 28–36% · Typical max 43%</span>
                </div>
                <p className="text-sm text-muted">
                  Uses your calculator settings: {formatCurrency(input.downPayment, { maximumFractionDigits: 0 })} down,{' '}
                  {formatPercent(input.interestRate, 3)} for {input.termYears} years.
                </p>
              </div>

              <div className="mortgage-page__afford-result">
                <span className="stat__label">You could afford up to</span>
                <span className="mortgage-page__afford-price">
                  {formatCurrency(affordability.maxHomePrice, { maximumFractionDigits: 0 })}
                </span>
                <dl className="mortgage-calc__stats">
                  <div>
                    <dt>Max monthly housing</dt>
                    <dd>{formatCurrency(affordability.maxMonthlyHousing, { maximumFractionDigits: 0 })}</dd>
                  </div>
                  <div>
                    <dt>Max loan</dt>
                    <dd>{formatCurrency(affordability.maxLoan, { maximumFractionDigits: 0 })}</dd>
                  </div>
                </dl>
                <Button
                  to={ROUTES.search({ listingType: 'sale', maxPrice: Math.round(affordability.maxHomePrice / 1000) * 1000 })}
                  disabled={affordability.maxHomePrice <= 0}
                  rightIcon="chevron-right"
                >
                  See homes in this range
                </Button>
              </div>
            </section>
          )}

          {tab === 'glossary' && (
            <section className="mortgage-page__panel" aria-label="Glossary">
              <dl className="mortgage-page__glossary">
                {GLOSSARY.map((g) => (
                  <div key={g.term} className="mortgage-page__term">
                    <dt>{g.term}</dt>
                    <dd>{g.definition}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-xs text-subtle mt-4">
                Default assumptions: {formatPercent(DEFAULT_MORTGAGE_INPUT.propertyTaxRate, 2)} property tax,{' '}
                {formatCurrency(DEFAULT_MORTGAGE_INPUT.insuranceYearly)} yearly insurance. Adjust them above for your area.
              </p>
            </section>
          )}
        </div>
      </div>
    </PageContainer>
  );
}
