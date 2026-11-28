import type { SortOption } from '@shared';
import { Select } from '@/components/ui';
import { SORT_OPTIONS } from '@/utils/labels';

export interface SortSelectProps {
  value?: SortOption;
  onChange: (value: SortOption) => void;
  className?: string;
}

export function SortSelect({ value = 'newest', onChange, className }: SortSelectProps) {
  return (
    <div className={className ? `sort-select ${className}` : 'sort-select'}>
      <label className="sort-select__label" htmlFor="sort-select">
        Sort by
      </label>
      <Select
        id="sort-select"
        aria-label="Sort results"
        options={SORT_OPTIONS}
        value={value}
        onChange={(e) => onChange(e.target.value as SortOption)}
      />
    </div>
  );
}
