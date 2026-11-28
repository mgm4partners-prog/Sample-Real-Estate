import { memo, useState, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Property } from '@shared';
import { Icon, IconButton } from '@/components/ui';
import { useCompare } from '@/context/CompareContext';
import { useFavorites } from '@/context/FavoritesContext';
import { ROUTES } from '@/App';
import { formatAddress, formatNumber, formatRelativeTime } from '@/utils/format';
import { PROPERTY_TYPE_LABELS } from '@/utils/labels';
import { cn } from '@/utils/classNames';
import { PriceTag } from './PriceTag';
import { StatusBadge } from './StatusBadge';
import '@/styles/features.css';

export type PropertyCardVariant = 'grid' | 'list';

export interface PropertyCardProps {
  property: Property;
  variant?: PropertyCardVariant;
  /** Visually emphasise (e.g. when the matching map pin is hovered). */
  highlighted?: boolean;
  onHoverChange?: (id: string | null) => void;
  /** Hide the compare toggle (e.g. inside the compare page itself). */
  hideCompare?: boolean;
  className?: string;
}

const NEW_LISTING_DAYS = 7;

export function isNewListing(createdAt: string, now = Date.now()): boolean {
  const created = new Date(createdAt).getTime();
  return Number.isFinite(created) && now - created < NEW_LISTING_DAYS * 24 * 60 * 60 * 1000;
}

export function coverImage(property: Pick<Property, 'images'>): string | null {
  if (!property.images.length) return null;
  return [...property.images].sort((a, b) => a.order - b.order)[0].url;
}

function PropertyCardBase({
  property,
  variant = 'grid',
  highlighted = false,
  onHoverChange,
  hideCompare = false,
  className,
}: PropertyCardProps) {
  const { isFavorite, toggle: toggleFavorite } = useFavorites();
  const compare = useCompare();
  const [imageFailed, setImageFailed] = useState(false);
  const [favBusy, setFavBusy] = useState(false);

  const href = ROUTES.property(property.slug);
  const image = coverImage(property);
  const favorited = isFavorite(property.id);
  const comparing = compare.has(property.id);

  const onFavorite = async (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (favBusy) return;
    setFavBusy(true);
    try {
      await toggleFavorite(property.id);
    } finally {
      setFavBusy(false);
    }
  };

  const onCompare = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    compare.toggle(property.id);
  };

  const isLand = property.propertyType === 'land';

  return (
    <article
      className={cn(
        'property-card',
        `property-card--${variant}`,
        { 'property-card--highlighted': highlighted },
        className,
      )}
      onMouseEnter={onHoverChange ? () => onHoverChange(property.id) : undefined}
      onMouseLeave={onHoverChange ? () => onHoverChange(null) : undefined}
    >
      <Link to={href} className="property-card__media" tabIndex={-1} aria-hidden="true">
        {image && !imageFailed ? (
          <img
            src={image}
            alt=""
            loading="lazy"
            className="property-card__image"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="property-card__image property-card__image--placeholder">
            <Icon name={isLand ? 'map' : 'home'} size={40} />
          </div>
        )}
        <div className="property-card__badges">
          <StatusBadge status={property.status} listingType={property.listingType} />
          {property.featured && <span className="property-card__flag property-card__flag--featured">Featured</span>}
          {isNewListing(property.createdAt) && <span className="property-card__flag">New</span>}
        </div>
        {property.images.length > 1 && (
          <span className="property-card__photo-count">
            <Icon name="eye" size={14} /> {property.images.length}
          </span>
        )}
      </Link>

      <div className="property-card__actions">
        <IconButton
          icon={favorited ? 'heart-filled' : 'heart'}
          label={favorited ? 'Remove from favorites' : 'Save to favorites'}
          active={favorited}
          size="sm"
          variant="secondary"
          className={cn('property-card__action', { 'property-card__action--on': favorited })}
          onClick={onFavorite}
          disabled={favBusy}
        />
        {!hideCompare && (
          <IconButton
            icon="compare"
            label={comparing ? 'Remove from compare' : 'Add to compare'}
            active={comparing}
            size="sm"
            variant="secondary"
            className={cn('property-card__action', { 'property-card__action--on': comparing })}
            onClick={onCompare}
          />
        )}
      </div>

      <div className="property-card__body">
        <div className="property-card__price-row">
          <PriceTag price={property.price} listingType={property.listingType} size={variant === 'list' ? 'lg' : 'md'} />
          <span className="property-card__type">{PROPERTY_TYPE_LABELS[property.propertyType]}</span>
        </div>
        <h3 className="property-card__title">
          <Link to={href} className="property-card__link">
            {property.title}
          </Link>
        </h3>
        <p className="property-card__address">
          <Icon name="map-pin" size={14} />
          <span className="truncate">{formatAddress(property.address)}</span>
        </p>
        <ul className="property-card__facts" aria-label="Key facts">
          {!isLand && (
            <>
              <li>
                <Icon name="bed" size={16} />
                <strong>{property.bedrooms}</strong> bd
              </li>
              <li>
                <Icon name="bath" size={16} />
                <strong>{property.bathrooms}</strong> ba
              </li>
            </>
          )}
          <li>
            <Icon name="area" size={16} />
            <strong>{formatNumber(isLand ? property.lotSizeSqft ?? property.areaSqft : property.areaSqft)}</strong> sqft
          </li>
          {variant === 'list' && property.parkingSpaces > 0 && (
            <li>
              <Icon name="car" size={16} />
              <strong>{property.parkingSpaces}</strong> parking
            </li>
          )}
        </ul>
        {variant === 'list' && (
          <>
            <p className="property-card__excerpt line-clamp-2">{property.description}</p>
            <div className="property-card__footer">
              {property.agent && (
                <span className="property-card__agent">Listed by {property.agent.user.name}</span>
              )}
              <span className="text-subtle text-xs">Listed {formatRelativeTime(property.createdAt)}</span>
            </div>
          </>
        )}
      </div>
    </article>
  );
}

export const PropertyCard = memo(PropertyCardBase);
