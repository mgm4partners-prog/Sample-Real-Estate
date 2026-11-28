import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Property } from '@shared';
import { pricePerSqft } from '@shared';
import { api } from '@/api';
import { getErrorMessage, isApiError } from '@/api/http';
import { Badge, Button, EmptyState, Icon, IconButton, PageLoader, Tooltip } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { ROUTES } from '@/App';
import { useCompare } from '@/context/CompareContext';
import { useFavorites } from '@/context/FavoritesContext';
import { useAsync } from '@/hooks';
import {
  AmenitiesList,
  PriceTag,
  PropertyFacts,
  PropertyGallery,
  PropertyGrid,
  PropertyMap,
  ShareButtons,
  StatusBadge,
} from '@/features/properties';
import { CompareTray } from '@/features/properties/CompareTray';
import { AgentContactCard } from '@/features/agents';
import { InquiryForm, ScheduleTourModal } from '@/features/inquiry';
import { MortgageCalculator } from '@/features/mortgage';
import { formatAddress, formatCurrency, formatDate, formatNumber, formatRelativeTime } from '@/utils/format';
import { LISTING_TYPE_LABELS, PROPERTY_TYPE_LABELS } from '@/utils/labels';
import '@/styles/features.css';

const DESCRIPTION_PREVIEW = 600;
const INQUIRY_FORM_ID = 'property-inquiry';

/** Sections in page order, used for the in-page nav. */
const SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'details', label: 'Details' },
  { id: 'amenities', label: 'Amenities' },
  { id: 'location', label: 'Location' },
  { id: 'payment', label: 'Payment' },
] as const;

/** Paragraphs from a plain-text description (blank lines separate paragraphs). */
export function toParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

function isAvailable(p: Property): boolean {
  return p.status === 'active' || p.status === 'pending';
}

function DescriptionBlock({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > DESCRIPTION_PREVIEW;
  const shown = long && !expanded ? `${text.slice(0, DESCRIPTION_PREVIEW).trimEnd()}…` : text;
  const paragraphs = toParagraphs(shown);
  return (
    <div className="property-detail__description">
      {paragraphs.length ? paragraphs.map((p, i) => <p key={i}>{p}</p>) : <p className="text-muted">No description provided.</p>}
      {long && (
        <Button variant="link" size="sm" onClick={() => setExpanded((e) => !e)} rightIcon={expanded ? 'chevron-up' : 'chevron-down'}>
          {expanded ? 'Show less' : 'Read full description'}
        </Button>
      )}
    </div>
  );
}

function SimilarListings({ propertyId }: { propertyId: string }) {
  const { data, loading, error } = useAsync((signal) => api.properties.similar(propertyId, signal), [propertyId]);
  if (error || (!loading && (!data || data.length === 0))) return null;
  return (
    <section className="property-detail__similar" aria-labelledby="similar-title">
      <h2 id="similar-title" className="property-detail__section-title">
        Similar homes nearby
      </h2>
      <PropertyGrid properties={(data ?? []).slice(0, 4)} loading={loading} skeletonCount={4} className="property-grid--four" />
    </section>
  );
}

export default function PropertyDetailPage() {
  const { idOrSlug = '' } = useParams<{ idOrSlug: string }>();
  const { data: property, loading, error, reload } = useAsync((signal) => api.properties.get(idOrSlug, signal), [idOrSlug]);
  const { isFavorite, toggle: toggleFavorite } = useFavorites();
  const compare = useCompare();
  const [tourOpen, setTourOpen] = useState(false);
  const [favBusy, setFavBusy] = useState(false);

  const mortgageDefaults = useMemo(
    () => (property ? { homePrice: property.price, downPayment: Math.round(property.price * 0.2) } : undefined),
    [property],
  );

  if (loading && !property) return <PageLoader />;

  if (error || !property) {
    const notFound = isApiError(error) && error.status === 404;
    return (
      <PageContainer documentTitle={notFound ? 'Listing not found' : 'Something went wrong'}>
        <EmptyState
          icon={notFound ? 'home' : 'alert'}
          title={notFound ? 'This listing is no longer available' : "We couldn't load this listing"}
          description={notFound ? 'It may have been sold, rented or removed by the agent.' : getErrorMessage(error)}
          action={
            notFound ? (
              <Button to={ROUTES.search()}>Browse other homes</Button>
            ) : (
              <Button variant="outline" onClick={() => void reload()}>
                Try again
              </Button>
            )
          }
        />
      </PageContainer>
    );
  }

  const favorited = isFavorite(property.id);
  const comparing = compare.has(property.id);
  const isSale = property.listingType === 'sale';
  const perSqft = isSale ? pricePerSqft(property.price, property.areaSqft) : null;
  const available = isAvailable(property);
  const agent = property.agent;

  const onFavorite = async () => {
    if (favBusy) return;
    setFavBusy(true);
    try {
      await toggleFavorite(property.id);
    } finally {
      setFavBusy(false);
    }
  };

  const scrollToInquiry = () => {
    document.getElementById(INQUIRY_FORM_ID)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const breadcrumbs = [
    { label: 'Home', to: ROUTES.home },
    { label: property.address.city, to: ROUTES.search({ city: property.address.city, state: property.address.state }) },
    { label: property.title },
  ];

  return (
    <PageContainer documentTitle={property.title} breadcrumbs={breadcrumbs}>
      <article className="property-detail">
        <PropertyGallery images={property.images} title={property.title} className="property-detail__gallery" />

        <header className="property-detail__header">
          <div className="property-detail__heading">
            <div className="property-detail__badges">
              <StatusBadge status={property.status} listingType={property.listingType} size="md" />
              <Badge variant="neutral">{PROPERTY_TYPE_LABELS[property.propertyType]}</Badge>
              <Badge variant="info">{LISTING_TYPE_LABELS[property.listingType]}</Badge>
              {property.featured && <Badge variant="primary">Featured</Badge>}
            </div>
            <h1 className="property-detail__title">{property.title}</h1>
            <p className="property-detail__address">
              <Icon name="map-pin" size={16} />
              {formatAddress(property.address)}
            </p>
          </div>

          <div className="property-detail__price-block">
            <PriceTag price={property.price} listingType={property.listingType} size="lg" />
            {perSqft !== null && (
              <span className="property-detail__per-sqft">{formatCurrency(perSqft)}/sqft</span>
            )}
            <div className="property-detail__toolbar">
              <IconButton
                icon={favorited ? 'heart-filled' : 'heart'}
                label={favorited ? 'Remove from favorites' : 'Save to favorites'}
                variant="outline"
                active={favorited}
                disabled={favBusy}
                onClick={onFavorite}
              />
              <Tooltip content={comparing ? 'Remove from compare' : compare.isFull ? 'Compare list is full' : 'Add to compare'}>
                <IconButton
                  icon="compare"
                  label={comparing ? 'Remove from compare' : 'Add to compare'}
                  variant="outline"
                  active={comparing}
                  onClick={() => compare.toggle(property.id)}
                />
              </Tooltip>
              <ShareButtons title={property.title} text={`${property.title} – ${formatAddress(property.address, { short: true })}`} />
            </div>
          </div>
        </header>

        <nav className="property-detail__nav" aria-label="On this page">
          {SECTIONS.filter((s) => s.id !== 'payment' || isSale).map((s) => (
            <a key={s.id} href={`#${s.id}`} className="property-detail__nav-link">
              {s.label}
            </a>
          ))}
        </nav>

        <div className="property-detail__layout">
          <div className="property-detail__main">
            {!available && (
              <div className="property-detail__notice" role="note">
                <Icon name="info" size={18} />
                This listing is {property.status}. You can still save it or contact the agent about similar homes.
              </div>
            )}

            <section id="overview" className="property-detail__section" aria-labelledby="overview-title">
              <h2 id="overview-title" className="property-detail__section-title">
                Overview
              </h2>
              <PropertyFacts property={property} variant="highlights" />
              <DescriptionBlock text={property.description} />
              <ul className="property-detail__meta">
                <li>
                  <Icon name="calendar" size={16} /> Listed {formatRelativeTime(property.createdAt)} ({formatDate(property.createdAt)})
                </li>
                <li>
                  <Icon name="eye" size={16} /> {formatNumber(property.viewCount)} views
                </li>
                <li>
                  <Icon name="heart" size={16} /> {formatNumber(property.favoriteCount)} saves
                </li>
              </ul>
            </section>

            <section id="details" className="property-detail__section" aria-labelledby="details-title">
              <h2 id="details-title" className="property-detail__section-title">
                Property details
              </h2>
              <PropertyFacts property={property} variant="details" />
            </section>

            <section id="amenities" className="property-detail__section" aria-labelledby="amenities-title">
              <h2 id="amenities-title" className="property-detail__section-title">
                Amenities
              </h2>
              <AmenitiesList amenities={property.amenities} />
            </section>

            <section id="location" className="property-detail__section" aria-labelledby="location-title">
              <h2 id="location-title" className="property-detail__section-title">
                Location
              </h2>
              <p className="text-muted mb-3">{formatAddress(property.address)}</p>
              <PropertyMap properties={[property]} selectedId={property.id} height={320} className="property-detail__map" />
              <Link
                to={ROUTES.search({ city: property.address.city, state: property.address.state, listingType: property.listingType })}
                className="property-detail__more-link"
              >
                More {property.listingType === 'rent' ? 'rentals' : 'homes for sale'} in {property.address.city}
                <Icon name="chevron-right" size={16} />
              </Link>
            </section>

            {isSale && (
              <section id="payment" className="property-detail__section" aria-labelledby="payment-title">
                <h2 id="payment-title" className="property-detail__section-title">
                  Estimated payment
                </h2>
                <MortgageCalculator
                  variant="compact"
                  lockPrice
                  defaultValue={mortgageDefaults}
                  footer={
                    <Button
                      variant="link"
                      size="sm"
                      to={`${ROUTES.mortgage}?price=${property.price}`}
                      rightIcon="chevron-right"
                    >
                      Open full calculator & amortization
                    </Button>
                  }
                />
              </section>
            )}
          </div>

          <aside className="property-detail__sidebar" aria-label="Contact">
            <div className="property-detail__sticky">
              {agent && (
                <AgentContactCard
                  agent={agent}
                  property={property}
                  onScheduleTour={available ? () => setTourOpen(true) : undefined}
                />
              )}
              {!agent && available && (
                <Button fullWidth leftIcon="calendar" variant="outline" onClick={() => setTourOpen(true)}>
                  Schedule a tour
                </Button>
              )}
              <div className="property-detail__inquiry surface">
                <InquiryForm id={INQUIRY_FORM_ID} property={property} agentName={agent?.user.name} />
              </div>
            </div>
          </aside>
        </div>

        <SimilarListings propertyId={property.id} />
      </article>

      <div className="property-detail__mobile-bar show-mobile">
        <div className="property-detail__mobile-price">
          <PriceTag price={property.price} listingType={property.listingType} size="sm" compact />
        </div>
        <Button variant="outline" size="sm" leftIcon="mail" onClick={scrollToInquiry}>
          Contact
        </Button>
        {available && (
          <Button size="sm" leftIcon="calendar" onClick={() => setTourOpen(true)}>
            Tour
          </Button>
        )}
      </div>

      <ScheduleTourModal open={tourOpen} onClose={() => setTourOpen(false)} property={property} />
      <CompareTray />
    </PageContainer>
  );
}
