import type { ReactNode } from 'react';
import type { PropertySearchParams } from '@shared';
import { formatNumber } from '@/utils/format';
import { PROPERTY_TYPE_LABELS } from '@/utils/labels';

export interface ResultsHeaderProps {
  params: PropertySearchParams;
  total?: number;
  page: number;
  pageSize: number;
  loading?: boolean;
  /** Right-aligned controls (sort, view toggle, save search). */
  actions?: ReactNode;
}

/** A descriptive heading like "Condos for rent in Austin". */
export function describeSearch(params: PropertySearchParams): string {
  const types = params.propertyType ?? [];
  const noun =
    types.length === 1 ? `${PROPERTY_TYPE_LABELS[types[0]]}s` : types.length > 1 ? 'Properties' : 'Homes';
  const mode = params.listingType === 'rent' ? ' for rent' : params.listingType === 'sale' ? ' for sale' : '';
  const where = params.city ? ` in ${params.city}${params.state ? `, ${params.state}` : ''}` : params.state ? ` in ${params.state}` : '';
  const query = params.q && !params.city ? ` matching “${params.q}”` : '';
  return `${noun}${mode}${where}${query}`;
}

export function ResultsHeader({ params, total, page, pageSize, loading, actions }: ResultsHeaderProps) {
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = total ? Math.min(total, page * pageSize) : 0;
  return (
    <div className="results-header">
      <div className="results-header__text">
        <h1 className="results-header__title">{describeSearch(params)}</h1>
        <p className="results-header__count" aria-live="polite">
          {loading && total === undefined
            ? 'Searching…'
            : total
              ? `Showing ${formatNumber(from)}–${formatNumber(to)} of ${formatNumber(total)} results`
              : 'No results'}
        </p>
      </div>
      {actions && <div className="results-header__actions">{actions}</div>}
    </div>
  );
}
