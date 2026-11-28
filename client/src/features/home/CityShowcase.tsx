import { Link } from 'react-router-dom';
import { Icon } from '@/components/ui';
import { ROUTES } from '@/App';
import { cn } from '@/utils/classNames';
import '@/styles/features.css';

export interface ShowcaseCity {
  city: string;
  state: string;
  tagline: string;
  /** Visual theme index for the generated tile background. */
  tone: number;
}

/** Curated cities with a short editorial tagline. Tiles use CSS-generated art, not photos. */
export const SHOWCASE_CITIES: ShowcaseCity[] = [
  { city: 'Austin', state: 'TX', tagline: 'Live music, tech and lakeside living', tone: 0 },
  { city: 'Denver', state: 'CO', tagline: 'Mountain views with a city pulse', tone: 1 },
  { city: 'Seattle', state: 'WA', tagline: 'Waterfront neighborhoods and evergreen parks', tone: 2 },
  { city: 'Miami', state: 'FL', tagline: 'Beachside condos and year-round sun', tone: 3 },
  { city: 'Chicago', state: 'IL', tagline: 'Classic brownstones and lakefront lofts', tone: 4 },
  { city: 'Nashville', state: 'TN', tagline: 'Southern charm and a booming downtown', tone: 5 },
];

export interface CityShowcaseProps {
  cities?: ShowcaseCity[];
  className?: string;
}

export function CityShowcase({ cities = SHOWCASE_CITIES, className }: CityShowcaseProps) {
  return (
    <section className={cn('section home-section city-showcase', className)} aria-labelledby="cities-title">
      <div className="container">
        <div className="home-section__header">
          <div>
            <span className="home-section__eyebrow">Explore</span>
            <h2 id="cities-title" className="home-section__title">
              Popular cities
            </h2>
            <p className="home-section__subtitle">Start with a place, then narrow it down.</p>
          </div>
        </div>

        <ul className="city-showcase__grid">
          {cities.map((c, i) => (
            <li key={`${c.city}-${c.state}`} className={cn('city-showcase__item', { 'city-showcase__item--wide': i === 0 })}>
              <Link
                to={ROUTES.search({ city: c.city, state: c.state })}
                className={cn('city-showcase__tile', `city-showcase__tile--tone-${c.tone % 6}`)}
              >
                <span className="city-showcase__skyline" aria-hidden="true">
                  {Array.from({ length: 7 }, (_, b) => (
                    <span key={b} style={{ height: `${30 + ((b * 37 + i * 19) % 55)}%` }} />
                  ))}
                </span>
                <span className="city-showcase__content">
                  <span className="city-showcase__name">
                    {c.city}, {c.state}
                  </span>
                  <span className="city-showcase__tagline">{c.tagline}</span>
                  <span className="city-showcase__cta">
                    Browse homes <Icon name="chevron-right" size={16} />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
