import { useLocation } from 'react-router-dom';
import { Button, Icon } from '@/components/ui';
import { ROUTES } from '@/App';
import { useCompare } from '@/context/CompareContext';
import { cn } from '@/utils/classNames';
import '@/styles/features.css';

export interface CompareTrayProps {
  className?: string;
}

/**
 * Floating bar shown while the user has properties queued for comparison.
 * Hidden on the compare page itself.
 */
export function CompareTray({ className }: CompareTrayProps) {
  const { ids, max, clear } = useCompare();
  const { pathname } = useLocation();

  if (ids.length === 0 || pathname === ROUTES.compare) return null;

  return (
    <div className={cn('compare-tray', className)} role="region" aria-label="Comparison list">
      <span className="compare-tray__icon" aria-hidden="true">
        <Icon name="compare" size={18} />
      </span>
      <span className="compare-tray__text" aria-live="polite">
        <strong>{ids.length}</strong> of {max} selected
      </span>
      <span className="compare-tray__slots" aria-hidden="true">
        {Array.from({ length: max }, (_, i) => (
          <span key={i} className={cn('compare-tray__slot', { 'compare-tray__slot--filled': i < ids.length })} />
        ))}
      </span>
      <Button variant="ghost" size="sm" onClick={clear}>
        Clear
      </Button>
      <Button size="sm" to={ROUTES.compare} disabled={ids.length < 2} rightIcon="chevron-right">
        {ids.length < 2 ? 'Add one more' : 'Compare'}
      </Button>
    </div>
  );
}
