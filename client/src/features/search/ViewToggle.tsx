import { Icon } from '@/components/ui';
import type { IconName } from '@/components/ui';
import { cn } from '@/utils/classNames';

export type ResultsView = 'grid' | 'list' | 'map';

export interface ViewToggleProps {
  value: ResultsView;
  onChange: (view: ResultsView) => void;
  /** Views to offer; map can be hidden on small screens. */
  views?: ResultsView[];
  className?: string;
}

const VIEW_META: Record<ResultsView, { label: string; icon: IconName }> = {
  grid: { label: 'Grid', icon: 'home' },
  list: { label: 'List', icon: 'menu' },
  map: { label: 'Map', icon: 'map' },
};

export function ViewToggle({ value, onChange, views = ['grid', 'list', 'map'], className }: ViewToggleProps) {
  return (
    <div className={cn('view-toggle', className)} role="radiogroup" aria-label="Results view">
      {views.map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={v === value}
          className={cn('view-toggle__option', { 'view-toggle__option--active': v === value })}
          onClick={() => onChange(v)}
          title={`${VIEW_META[v].label} view`}
        >
          <Icon name={VIEW_META[v].icon} size={16} />
          <span className="view-toggle__label">{VIEW_META[v].label}</span>
        </button>
      ))}
    </div>
  );
}
