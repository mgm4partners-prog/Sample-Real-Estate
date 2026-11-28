import { useMemo } from 'react';
import type { PropertySearchParams } from '@shared';
import { Button, Icon } from '@/components/ui';
import { cn } from '@/utils/classNames';
import { deriveFilterChips, chipRemovalPatch, type FilterChip } from './filterUtils';

export interface ActiveFilterChipsProps {
  params: PropertySearchParams;
  onRemove: (patch: Partial<PropertySearchParams>, chip: FilterChip) => void;
  onClearAll?: () => void;
  className?: string;
}

export function ActiveFilterChips({ params, onRemove, onClearAll, className }: ActiveFilterChipsProps) {
  const chips = useMemo(() => deriveFilterChips(params), [params]);
  if (chips.length === 0) return null;
  return (
    <div className={cn('filter-chips', className)} aria-label="Active filters">
      <ul className="filter-chips__list">
        {chips.map((chip) => (
          <li key={chip.id}>
            <button
              type="button"
              className="filter-chips__chip"
              onClick={() => onRemove(chipRemovalPatch(params, chip), chip)}
              aria-label={`Remove filter ${chip.label}`}
            >
              <span>{chip.label}</span>
              <Icon name="close" size={14} />
            </button>
          </li>
        ))}
      </ul>
      {onClearAll && chips.length > 1 && (
        <Button variant="link" size="sm" onClick={onClearAll}>
          Clear all
        </Button>
      )}
    </div>
  );
}
