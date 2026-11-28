import { useEffect, useMemo, useState } from 'react';
import type { AmortizationRow } from '@shared';
import { Button, EmptyState, Pagination } from '@/components/ui';
import { cn } from '@/utils/classNames';
import { formatCurrency, formatDate } from '@/utils/format';
import { groupByYear, type YearlyAmortizationRow } from './mortgageMath';
import '@/styles/features.css';

export type AmortizationMode = 'yearly' | 'monthly';

export interface AmortizationTableProps {
  schedule: AmortizationRow[];
  /** First payment date; defaults to the first day of next month. */
  startDate?: Date;
  defaultMode?: AmortizationMode;
  /** Rows per page; yearly mode shows all years when they fit on one page. */
  pageSize?: number;
  className?: string;
}

interface DisplayRow {
  key: string;
  period: string;
  sub?: string;
  payment: number;
  principal: number;
  interest: number;
  balance: number;
}

export function firstPaymentDate(from = new Date()): Date {
  return new Date(from.getFullYear(), from.getMonth() + 1, 1);
}

export function monthDate(start: Date, monthNumber: number): Date {
  return new Date(start.getFullYear(), start.getMonth() + monthNumber - 1, 1);
}

/** Serialize the schedule as CSV (monthly rows). */
export function scheduleToCsv(schedule: AmortizationRow[], start: Date): string {
  const header = 'Month,Date,Payment,Principal,Interest,Balance';
  const lines = schedule.map((r) =>
    [
      r.month,
      formatDate(monthDate(start, r.month), { year: 'numeric', month: '2-digit' }),
      r.payment.toFixed(2),
      r.principal.toFixed(2),
      r.interest.toFixed(2),
      r.balance.toFixed(2),
    ].join(','),
  );
  return [header, ...lines].join('\n');
}

const fmt = (n: number) => formatCurrency(n, { maximumFractionDigits: 0 });

export function AmortizationTable({
  schedule,
  startDate,
  defaultMode = 'yearly',
  pageSize = 12,
  className,
}: AmortizationTableProps) {
  const [mode, setMode] = useState<AmortizationMode>(defaultMode);
  const [page, setPage] = useState(1);
  const start = useMemo(() => startDate ?? firstPaymentDate(), [startDate]);

  const yearly = useMemo<YearlyAmortizationRow[]>(() => groupByYear(schedule), [schedule]);

  const rows = useMemo<DisplayRow[]>(() => {
    if (mode === 'yearly') {
      return yearly.map((y) => {
        const first = monthDate(start, (y.year - 1) * 12 + 1);
        return {
          key: `y${y.year}`,
          period: `Year ${y.year}`,
          sub: String(first.getFullYear()),
          payment: y.payment,
          principal: y.principal,
          interest: y.interest,
          balance: y.balance,
        };
      });
    }
    return schedule.map((r) => ({
      key: `m${r.month}`,
      period: `#${r.month}`,
      sub: formatDate(monthDate(start, r.month), { month: 'short', year: 'numeric' }),
      payment: r.payment,
      principal: r.principal,
      interest: r.interest,
      balance: r.balance,
    }));
  }, [mode, yearly, schedule, start]);

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  useEffect(() => setPage(1), [mode, schedule.length]);
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const visible = rows.slice((page - 1) * pageSize, page * pageSize);
  const totals = useMemo(
    () =>
      schedule.reduce(
        (acc, r) => ({ payment: acc.payment + r.payment, principal: acc.principal + r.principal, interest: acc.interest + r.interest }),
        { payment: 0, principal: 0, interest: 0 },
      ),
    [schedule],
  );

  // First payment in which principal outweighs interest.
  const crossover = useMemo(() => {
    const row = schedule.find((r) => r.principal >= r.interest);
    return row && row.month > 1 ? { month: row.month } : null;
  }, [schedule]);

  const download = () => {
    const blob = new Blob([scheduleToCsv(schedule, start)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'amortization-schedule.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (schedule.length === 0) {
    return (
      <EmptyState
        icon="info"
        title="No schedule to show"
        description="Enter a home price above your down payment to see how the loan is paid off."
        className={className}
      />
    );
  }

  return (
    <div className={cn('amortization', className)}>
      <div className="amortization__toolbar">
        <div className="amortization__toggle" role="radiogroup" aria-label="Schedule granularity">
          {(['yearly', 'monthly'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              className={cn('amortization__toggle-option', { 'amortization__toggle-option--active': mode === m })}
              onClick={() => setMode(m)}
            >
              {m === 'yearly' ? 'Yearly' : 'Monthly'}
            </button>
          ))}
        </div>
        <Button variant="ghost" size="sm" leftIcon="upload" onClick={download}>
          Download CSV
        </Button>
      </div>

      {crossover && (
        <p className="amortization__insight text-sm text-muted">
          From payment #{crossover.month} ({formatDate(monthDate(start, crossover.month), { month: 'short', year: 'numeric' })}),
          more of each payment goes to principal than to interest.
        </p>
      )}

      <div className="table-wrap">
        <table className="table amortization__table">
          <caption className="sr-only">
            {mode === 'yearly' ? 'Yearly' : 'Monthly'} amortization schedule, page {page} of {totalPages}
          </caption>
          <thead>
            <tr>
              <th scope="col">{mode === 'yearly' ? 'Year' : 'Payment'}</th>
              <th scope="col" className="text-right">
                Paid
              </th>
              <th scope="col" className="text-right">
                Principal
              </th>
              <th scope="col" className="text-right">
                Interest
              </th>
              <th scope="col" className="text-right">
                Balance
              </th>
              <th scope="col" className="amortization__split-col hide-mobile">
                <span className="sr-only">Principal vs interest</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const principalShare = r.payment > 0 ? (r.principal / r.payment) * 100 : 0;
              return (
                <tr key={r.key}>
                  <th scope="row" className="amortization__period">
                    <span>{r.period}</span>
                    {r.sub && <span className="amortization__period-sub">{r.sub}</span>}
                  </th>
                  <td className="text-right">{fmt(r.payment)}</td>
                  <td className="text-right amortization__principal">{fmt(r.principal)}</td>
                  <td className="text-right amortization__interest">{fmt(r.interest)}</td>
                  <td className="text-right font-medium">{fmt(r.balance)}</td>
                  <td className="amortization__split-col hide-mobile">
                    <span
                      className="amortization__split"
                      title={`${Math.round(principalShare)}% principal`}
                      aria-label={`${Math.round(principalShare)}% principal`}
                    >
                      <span className="amortization__split-principal" style={{ width: `${principalShare}%` }} />
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td className="text-right">{fmt(totals.payment)}</td>
              <td className="text-right">{fmt(totals.principal)}</td>
              <td className="text-right">{fmt(totals.interest)}</td>
              <td className="text-right">{fmt(0)}</td>
              <td className="hide-mobile" />
            </tr>
          </tfoot>
        </table>
      </div>

      <Pagination page={page} totalPages={totalPages} onChange={setPage} />
    </div>
  );
}
