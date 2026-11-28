import { Link } from 'react-router-dom';
import { Icon } from '@/components/ui/Icon';
import { useTheme, type ThemePreference } from '@/context/ThemeContext';
import { ROUTES } from '@/routes';

const COLUMNS: Array<{ heading: string; links: Array<{ label: string; to: string }> }> = [
  {
    heading: 'Explore',
    links: [
      { label: 'Homes for sale', to: ROUTES.search({ listingType: 'sale' }) },
      { label: 'Homes for rent', to: ROUTES.search({ listingType: 'rent' }) },
      { label: 'Newest listings', to: ROUTES.search({ sort: 'newest' }) },
      { label: 'Compare homes', to: ROUTES.compare },
    ],
  },
  {
    heading: 'Tools',
    links: [
      { label: 'Mortgage calculator', to: ROUTES.mortgage },
      { label: 'Find an agent', to: ROUTES.agents },
      { label: 'Saved searches', to: ROUTES.savedSearches },
      { label: 'Favorites', to: ROUTES.favorites },
    ],
  },
  {
    heading: 'Account',
    links: [
      { label: 'Sign in', to: ROUTES.login() },
      { label: 'Create account', to: ROUTES.register },
      { label: 'Dashboard', to: ROUTES.dashboard },
      { label: 'Settings', to: ROUTES.settings },
    ],
  },
];

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string }> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export function Footer() {
  const { preference, setPreference } = useTheme();
  const year = new Date().getFullYear();
  return (
    <footer className="footer">
      <div className="container footer__inner">
        <div className="footer__brand">
          <Link to={ROUTES.home} className="header__brand">
            <span className="header__logo" aria-hidden="true">
              <Icon name="home" size={22} />
            </span>
            <span className="header__brand-name">EstateHub</span>
          </Link>
          <p className="footer__tagline">
            Search homes for sale and rent, compare listings side by side, and connect with trusted local agents.
          </p>
          <label className="footer__theme">
            <span className="text-sm text-muted">Theme</span>
            <select
              className="select select--sm"
              value={preference}
              onChange={(e) => setPreference(e.target.value as ThemePreference)}
            >
              {THEME_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.heading} className="footer__col" aria-label={col.heading}>
            <h2 className="footer__heading">{col.heading}</h2>
            <ul className="footer__links">
              {col.links.map((l) => (
                <li key={l.label}>
                  <Link to={l.to} className="footer__link">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="container footer__bottom">
        <span>© {year} EstateHub. All rights reserved.</span>
        <span className="text-subtle">Listing information is deemed reliable but not guaranteed.</span>
      </div>
    </footer>
  );
}
