import type { ReactNode } from 'react';
import { Badge, Button } from '@/components/ui';
import { formatCurrency, formatNumber } from '@/utils/format';
import { LISTING_STATUS_LABELS, LISTING_TYPE_LABELS, PROPERTY_TYPE_LABELS, STATUS_BADGE_VARIANT } from '@/utils/labels';
import {
  EDITOR_STEPS,
  parseNumber,
  stepForField,
  type EditorStepId,
  type ListingDraft,
  type ListingErrors,
} from './validation';

export interface ReviewStepProps {
  draft: ListingDraft;
  errors: ListingErrors;
  onEdit: (step: EditorStepId) => void;
}

const show = (raw: string, fmt: (n: number) => string = (n) => formatNumber(n)) => {
  const n = parseNumber(raw);
  return n === null || Number.isNaN(n) ? '—' : fmt(n);
};

function Section({
  title,
  step,
  onEdit,
  errorCount,
  children,
}: {
  title: string;
  step: EditorStepId;
  onEdit: (step: EditorStepId) => void;
  errorCount: number;
  children: ReactNode;
}) {
  return (
    <section className="listing-review__section">
      <header className="listing-review__header">
        <h3 className="listing-review__title">
          {title}
          {errorCount > 0 && (
            <Badge variant="danger" size="sm">
              {errorCount} {errorCount === 1 ? 'issue' : 'issues'}
            </Badge>
          )}
        </h3>
        <Button type="button" variant="link" size="sm" onClick={() => onEdit(step)}>
          Edit
        </Button>
      </header>
      {children}
    </section>
  );
}

/** Read-only summary of the whole draft with per-section error counts and jump links. */
export function ReviewStep({ draft, errors, onEdit }: ReviewStepProps) {
  const errorEntries = Object.entries(errors).filter(([, v]) => v) as Array<[string, string]>;
  const countFor = (step: EditorStepId) => errorEntries.filter(([k]) => stepForField(k) === step).length;
  const a = draft.address;

  return (
    <div className="listing-review">
      {errorEntries.length > 0 ? (
        <div className="listing-review__alert" role="alert">
          <strong>Fix {errorEntries.length === 1 ? 'this issue' : `these ${errorEntries.length} issues`} before saving:</strong>
          <ul>
            {errorEntries.map(([field, message]) => (
              <li key={field}>
                <button type="button" className="btn btn--link btn--sm" onClick={() => onEdit(stepForField(field))}>
                  {EDITOR_STEPS.find((s) => s.id === stepForField(field))?.label}
                </button>{' '}
                {message}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="listing-review__ok">Everything looks good. Save to {draft.status === 'draft' ? 'keep it as a draft' : 'publish it'}.</p>
      )}

      <Section title="Basics" step="basics" onEdit={onEdit} errorCount={countFor('basics')}>
        <h4 className="listing-review__headline">{draft.title || 'Untitled listing'}</h4>
        <div className="cluster">
          <Badge variant={STATUS_BADGE_VARIANT[draft.status]}>{LISTING_STATUS_LABELS[draft.status]}</Badge>
          <Badge variant="neutral">{PROPERTY_TYPE_LABELS[draft.propertyType]}</Badge>
          <Badge variant="neutral">{LISTING_TYPE_LABELS[draft.listingType]}</Badge>
          {draft.featured && <Badge variant="primary">Featured</Badge>}
        </div>
        <p className="listing-review__price">
          {show(draft.price, (n) => formatCurrency(n))}
          {draft.listingType === 'rent' && <span className="text-muted"> / month</span>}
        </p>
        <p className="listing-review__description">{draft.description || <span className="text-muted">No description</span>}</p>
      </Section>

      <Section title="Location" step="location" onEdit={onEdit} errorCount={countFor('location')}>
        <p>
          {a.street || '—'}
          <br />
          {[a.city, a.state].filter(Boolean).join(', ')} {a.zip} {a.country}
        </p>
        <p className="text-sm text-muted">
          {a.lat && a.lng ? `Pin at ${a.lat}, ${a.lng}` : 'No map pin'}
        </p>
      </Section>

      <Section title="Details" step="details" onEdit={onEdit} errorCount={countFor('details')}>
        <dl className="listing-review__facts">
          <div><dt>Bedrooms</dt><dd>{show(draft.bedrooms)}</dd></div>
          <div><dt>Bathrooms</dt><dd>{show(draft.bathrooms, (n) => String(n))}</dd></div>
          <div><dt>Living area</dt><dd>{show(draft.areaSqft, (n) => `${formatNumber(n)} sqft`)}</dd></div>
          <div><dt>Lot size</dt><dd>{show(draft.lotSizeSqft, (n) => `${formatNumber(n)} sqft`)}</dd></div>
          <div><dt>Year built</dt><dd>{show(draft.yearBuilt, (n) => String(n))}</dd></div>
          <div><dt>Parking</dt><dd>{show(draft.parkingSpaces)}</dd></div>
        </dl>
      </Section>

      <Section title="Amenities" step="amenities" onEdit={onEdit} errorCount={countFor('amenities')}>
        {draft.amenities.length > 0 ? (
          <div className="cluster">
            {draft.amenities.map((am) => (
              <span key={am} className="chip">{am}</span>
            ))}
          </div>
        ) : (
          <p className="text-muted">None selected</p>
        )}
      </Section>

      <Section title="Photos" step="photos" onEdit={onEdit} errorCount={countFor('photos')}>
        {draft.images.length > 0 ? (
          <ul className="listing-review__photos">
            {draft.images.map((img, i) => (
              <li key={img.key}>
                <img src={img.url} alt={img.caption || `Photo ${i + 1}`} loading="lazy" />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">No photos yet</p>
        )}
      </Section>
    </div>
  );
}
