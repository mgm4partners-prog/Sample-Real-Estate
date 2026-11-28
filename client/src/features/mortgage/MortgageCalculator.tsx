import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { MortgageInput, MortgageResult } from '@shared';
import { Button, Checkbox, Input } from '@/components/ui';
import { cn } from '@/utils/classNames';
import { formatCurrency, formatDate, formatPercent } from '@/utils/format';
import {
  DEFAULT_MORTGAGE_INPUT,
  TERM_OPTIONS,
  calculateMortgage,
  downPaymentPercent,
  estimatePmi,
  roundCents,
} from './mortgageMath';
import { PaymentBreakdown } from './PaymentBreakdown';
import '@/styles/features.css';

export type FullMortgageInput = Required<MortgageInput>;

export interface MortgageCalculatorProps {
  /** Starting values; anything omitted falls back to DEFAULT_MORTGAGE_INPUT. */
  defaultValue?: Partial<MortgageInput>;
  /** Fires after every committed change with the new input and computed result. */
  onChange?: (input: FullMortgageInput, result: MortgageResult, pmiMonthly: number) => void;
  /** Compact keeps the advanced costs collapsed and stacks the result under the form. */
  variant?: 'full' | 'compact';
  /** Disable editing the home price (used on a listing page). */
  lockPrice?: boolean;
  /** Extra content under the results (e.g. "Open full calculator" link). */
  footer?: ReactNode;
  className?: string;
}

export const RATE_MIN = 0;
export const RATE_MAX = 15;
export const DOWN_PRESETS = [3.5, 5, 10, 20] as const;

/** Merge a partial input over defaults and sanitize values into sane ranges. */
export function normalizeMortgageInput(partial: Partial<MortgageInput> = {}): FullMortgageInput {
  const merged = { ...DEFAULT_MORTGAGE_INPUT, ...stripUndefined(partial) };
  const homePrice = clamp(merged.homePrice, 0, 100_000_000);
  return {
    homePrice,
    downPayment: clamp(merged.downPayment, 0, homePrice),
    interestRate: clamp(merged.interestRate, RATE_MIN, RATE_MAX),
    termYears: clamp(Math.round(merged.termYears), 1, 40),
    propertyTaxRate: clamp(merged.propertyTaxRate, 0, 10),
    insuranceYearly: clamp(merged.insuranceYearly, 0, 100_000),
    hoaMonthly: clamp(merged.hoaMonthly, 0, 50_000),
  };
}

function stripUndefined<T extends object>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  (Object.keys(obj) as Array<keyof T>).forEach((k) => {
    const v = obj[k];
    if (v !== undefined && v !== null && !(typeof v === 'number' && !Number.isFinite(v))) out[k] = v;
  });
  return out;
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

/** Parse "1,250,000", "$450k", "6.5%" style user input. Returns null when unparseable. */
export function parseNumberInput(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase().replace(/[$,%\s]/g, '');
  if (cleaned === '') return null;
  const match = /^(-?\d*\.?\d+)([km])?$/.exec(cleaned);
  if (!match) return null;
  const base = Number(match[1]);
  if (!Number.isFinite(base)) return null;
  const mult = match[2] === 'k' ? 1_000 : match[2] === 'm' ? 1_000_000 : 1;
  return base * mult;
}

function formatPlain(n: number, digits: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(n);
}

interface NumberFieldProps {
  label: string;
  value: number;
  onCommit: (value: number) => void;
  prefix?: string;
  suffix?: string;
  digits?: number;
  hint?: string;
  error?: string;
  disabled?: boolean;
  min?: number;
  max?: number;
}

/**
 * Text input that accepts loosely formatted numbers, shows thousands separators
 * when not focused, and only commits parsed values (so clearing the field while
 * typing doesn't snap it to 0).
 */
function NumberField({ label, value, onCommit, prefix, suffix, digits = 0, hint, error, disabled, min, max }: NumberFieldProps) {
  const display = (n: number) => `${prefix ?? ''}${formatPlain(n, digits)}`;
  const [text, setText] = useState(() => display(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(`${prefix ?? ''}${formatPlain(value, digits)}`);
  }, [value, digits, prefix]);

  const commit = (raw: string) => {
    const parsed = parseNumberInput(raw);
    if (parsed === null) return;
    const bounded = clamp(parsed, min ?? -Infinity, max ?? Infinity);
    onCommit(digits === 0 ? Math.round(bounded) : roundCents(bounded));
  };

  return (
    <Input
      label={label}
      hint={hint}
      error={error}
      inputMode="decimal"
      disabled={disabled}
      value={text}
      rightElement={suffix ? <span className="mortgage-calc__unit">{suffix}</span> : undefined}
      onFocus={(e) => {
        focused.current = true;
        e.currentTarget.select();
      }}
      onChange={(e) => {
        setText(e.target.value);
        commit(e.target.value);
      }}
      onBlur={() => {
        focused.current = false;
        setText(display(value));
      }}
      placeholder={prefix ? `${prefix}0` : '0'}
    />
  );
}

export function MortgageCalculator({
  defaultValue,
  onChange,
  variant = 'full',
  lockPrice = false,
  footer,
  className,
}: MortgageCalculatorProps) {
  const rateId = useId();
  const [input, setInput] = useState<FullMortgageInput>(() => normalizeMortgageInput(defaultValue));
  const [includePmi, setIncludePmi] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(variant === 'full');

  // When the host page swaps the home price (navigating between listings), follow it
  // while keeping the user's chosen down payment percentage.
  const externalPrice = defaultValue?.homePrice;
  useEffect(() => {
    if (externalPrice === undefined) return;
    setInput((prev) => {
      if (prev.homePrice === externalPrice) return prev;
      const pct = downPaymentPercent(prev.homePrice, prev.downPayment);
      return normalizeMortgageInput({ ...prev, homePrice: externalPrice, downPayment: (externalPrice * pct) / 100 });
    });
  }, [externalPrice]);

  const result = useMemo(() => calculateMortgage(input), [input]);
  const downPct = downPaymentPercent(input.homePrice, input.downPayment);
  const pmi = includePmi ? estimatePmi(input.homePrice, input.downPayment) : 0;
  const monthlyWithPmi = roundCents(result.monthlyTotal + pmi);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useEffect(() => {
    onChangeRef.current?.(input, result, pmi);
  }, [input, result, pmi]);

  const update = (patch: Partial<FullMortgageInput>) => setInput((prev) => normalizeMortgageInput({ ...prev, ...patch }));

  const setPrice = (homePrice: number) =>
    setInput((prev) => normalizeMortgageInput({ ...prev, homePrice, downPayment: (homePrice * downPaymentPercent(prev.homePrice, prev.downPayment)) / 100 }));

  const setDownPct = (pct: number) => update({ downPayment: Math.round((input.homePrice * clamp(pct, 0, 100)) / 100) });

  const payoff = useMemo(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + result.schedule.length);
    return d;
  }, [result.schedule.length]);

  const downError = input.homePrice > 0 && input.downPayment >= input.homePrice ? 'Down payment covers the full price' : undefined;
  const isCompact = variant === 'compact';

  return (
    <div className={cn('mortgage-calc', `mortgage-calc--${variant}`, className)}>
      <form className="mortgage-calc__form" onSubmit={(e) => e.preventDefault()} aria-label="Mortgage inputs">
        <NumberField
          label="Home price"
          prefix="$"
          value={input.homePrice}
          onCommit={setPrice}
          disabled={lockPrice}
          min={0}
          hint={lockPrice ? 'Listing price' : undefined}
        />

        <div className="mortgage-calc__pair">
          <NumberField
            label="Down payment"
            prefix="$"
            value={input.downPayment}
            onCommit={(downPayment) => update({ downPayment })}
            error={downError}
            min={0}
          />
          <NumberField label="Down %" suffix="%" digits={1} value={roundCents(downPct)} onCommit={setDownPct} min={0} max={100} />
        </div>
        <div className="mortgage-calc__presets" role="group" aria-label="Down payment presets">
          {DOWN_PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              className={cn('chip', { 'chip--active': Math.abs(downPct - p) < 0.05 })}
              onClick={() => setDownPct(p)}
            >
              {p}%
            </button>
          ))}
        </div>

        <div className="mortgage-calc__rate">
          <NumberField
            label="Interest rate"
            suffix="%"
            digits={3}
            value={input.interestRate}
            onCommit={(interestRate) => update({ interestRate })}
            min={RATE_MIN}
            max={RATE_MAX}
          />
          <label htmlFor={rateId} className="sr-only">
            Interest rate slider
          </label>
          <input
            id={rateId}
            type="range"
            className="mortgage-calc__slider"
            min={1}
            max={12}
            step={0.125}
            value={input.interestRate}
            onChange={(e) => update({ interestRate: Number(e.target.value) })}
            aria-valuetext={formatPercent(input.interestRate, 3)}
          />
        </div>

        <fieldset className="mortgage-calc__terms">
          <legend className="field__label">Loan term</legend>
          <div className="mortgage-calc__term-options" role="radiogroup" aria-label="Loan term">
            {TERM_OPTIONS.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={input.termYears === t}
                className={cn('mortgage-calc__term', { 'mortgage-calc__term--active': input.termYears === t })}
                onClick={() => update({ termYears: t })}
              >
                {t} yr
              </button>
            ))}
          </div>
        </fieldset>

        {isCompact && (
          <Button
            variant="link"
            size="sm"
            rightIcon={showAdvanced ? 'chevron-up' : 'chevron-down'}
            onClick={() => setShowAdvanced((s) => !s)}
            aria-expanded={showAdvanced}
          >
            {showAdvanced ? 'Hide' : 'Add'} taxes, insurance & HOA
          </Button>
        )}

        {showAdvanced && (
          <div className="mortgage-calc__advanced">
            <NumberField
              label="Property tax"
              suffix="%/yr"
              digits={2}
              value={input.propertyTaxRate}
              onCommit={(propertyTaxRate) => update({ propertyTaxRate })}
              hint={formatCurrency(result.monthlyTax, { maximumFractionDigits: 0 }) + '/mo'}
              min={0}
              max={10}
            />
            <NumberField
              label="Home insurance"
              prefix="$"
              suffix="/yr"
              value={input.insuranceYearly}
              onCommit={(insuranceYearly) => update({ insuranceYearly })}
              min={0}
            />
            <NumberField
              label="HOA dues"
              prefix="$"
              suffix="/mo"
              value={input.hoaMonthly}
              onCommit={(hoaMonthly) => update({ hoaMonthly })}
              min={0}
            />
            <Checkbox
              label="Include PMI estimate"
              description="Lenders usually require mortgage insurance below 20% down."
              checked={includePmi}
              onChange={(e) => setIncludePmi(e.target.checked)}
            />
          </div>
        )}
      </form>

      <div className="mortgage-calc__result" aria-live="polite">
        <div className="mortgage-calc__headline">
          <span className="mortgage-calc__headline-label">Estimated monthly payment</span>
          <span className="mortgage-calc__headline-value">{formatCurrency(monthlyWithPmi, { maximumFractionDigits: 0 })}</span>
        </div>

        <PaymentBreakdown result={result} pmiMonthly={pmi} size={isCompact ? 150 : 200} />

        <dl className="mortgage-calc__stats">
          <div>
            <dt>Loan amount</dt>
            <dd>{formatCurrency(result.loanAmount, { maximumFractionDigits: 0 })}</dd>
          </div>
          <div>
            <dt>Total interest</dt>
            <dd>{formatCurrency(result.totalInterest, { maximumFractionDigits: 0 })}</dd>
          </div>
          <div>
            <dt>Total of payments</dt>
            <dd>{formatCurrency(result.totalPaid, { maximumFractionDigits: 0 })}</dd>
          </div>
          <div>
            <dt>Payoff date</dt>
            <dd>{result.schedule.length > 0 ? formatDate(payoff, { month: 'short', year: 'numeric' }) : '—'}</dd>
          </div>
        </dl>

        {pmi > 0 && (
          <p className="mortgage-calc__note text-xs text-muted">
            Includes an estimated {formatCurrency(pmi, { maximumFractionDigits: 0 })}/mo PMI until you reach 20% equity.
          </p>
        )}
        <p className="mortgage-calc__note text-xs text-subtle">
          Estimates only. Your actual rate and payment depend on credit, lender fees and local tax rates.
        </p>
        {footer}
      </div>
    </div>
  );
}
