import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { ListingType, PropertySearchParams } from '@shared';
import { ROUTES } from '@/App';
import { SearchBar, type SearchSubmitValue } from '@/features/search';
import { cn } from '@/utils/classNames';
import '@/styles/features.css';

type HeroMode = 'all' | ListingType;

const MODES: Array<{ value: HeroMode; label: string }> = [
  { value: 'sale', label: 'Buy' },
  { value: 'rent', label: 'Rent' },
  { value: 'all', label: 'All' },
];

export interface QuickSearch {
  label: string;
  params: PropertySearchParams;
}

export const QUICK_SEARCHES: QuickSearch[] = [
  { label: 'Homes under $500K', params: { listingType: 'sale', propertyType: ['house'], maxPrice: 500_000 } },
  { label: 'Pet-friendly rentals', params: { listingType: 'rent', amenities: ['Pet Friendly'] } },
  { label: 'Condos with a pool', params: { propertyType: ['condo'], amenities: ['Pool'] } },
  { label: '4+ bedrooms', params: { minBeds: 4 } },
  { label: 'New this week', params: { sort: 'newest' } },
];

export interface HeroProps {
  className?: string;
}

export function Hero({ className }: HeroProps) {
  const navigate = useNavigate();
  const [mode, setMode] = useState<HeroMode>('sale');

  const onSubmit = (value: SearchSubmitValue) => {
    navigate(ROUTES.search({ ...value, listingType: mode === 'all' ? undefined : mode }));
  };

  return (
    <section className={cn('hero', className)} aria-labelledby="hero-title">
      <div className="hero__backdrop" aria-hidden="true">
        <span className="hero__shape hero__shape--1" />
        <span className="hero__shape hero__shape--2" />
        <span className="hero__shape hero__shape--3" />
      </div>
      <div className="container hero__inner">
        <span className="hero__eyebrow">Thousands of verified listings</span>
        <h1 id="hero-title" className="hero__title">
          Find a place that <span className="hero__highlight">feels like home</span>
        </h1>
        <p className="hero__subtitle">
          Search homes for sale and rent, compare them side by side, estimate your payment, and talk to local agents
          — all in one place.
        </p>

        <div className="hero__search">
          <div className="hero__modes" role="tablist" aria-label="What are you looking for?">
            {MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                role="tab"
                aria-selected={mode === m.value}
                className={cn('hero__mode', { 'hero__mode--active': mode === m.value })}
                onClick={() => setMode(m.value)}
              >
                {m.label}
              </button>
            ))}
          </div>
          <SearchBar
            size="lg"
            onSubmit={onSubmit}
            placeholder={mode === 'rent' ? 'Where do you want to rent?' : 'City, neighborhood, address or keyword'}
          />
        </div>

        <nav className="hero__quick" aria-label="Popular searches">
          <span className="hero__quick-label">Popular:</span>
          {QUICK_SEARCHES.map((q) => (
            <Link key={q.label} to={ROUTES.search(q.params)} className="hero__quick-link">
              {q.label}
            </Link>
          ))}
        </nav>
      </div>
    </section>
  );
}
