import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Property } from '@shared';
import { api } from '@/api';
import { Button, Icon } from '@/components/ui';
import { useAsync, useDebounce, useOnClickOutside } from '@/hooks';
import { ROUTES } from '@/App';
import { formatPrice } from '@/utils/format';
import { cn } from '@/utils/classNames';

export interface SearchSubmitValue {
  q?: string;
  city?: string;
}

export interface SearchBarProps {
  initialValue?: string;
  /** Called on submit / city pick. Defaults to navigating to /search. */
  onSubmit?: (value: SearchSubmitValue) => void;
  placeholder?: string;
  size?: 'md' | 'lg';
  autoFocus?: boolean;
  className?: string;
}

type Suggestion =
  | { kind: 'query'; id: string; label: string; q: string }
  | { kind: 'city'; id: string; label: string; city: string; count: number }
  | { kind: 'property'; id: string; label: string; property: Property };

const MIN_CHARS = 2;

/** Build suggestions: the raw query, matching cities, then matching listings. */
export function buildSuggestions(query: string, properties: Property[]): Suggestion[] {
  const q = query.trim();
  if (q.length < MIN_CHARS) return [];
  const lower = q.toLowerCase();
  const cities = new Map<string, { city: string; state: string; count: number }>();
  for (const p of properties) {
    const key = `${p.address.city}|${p.address.state}`;
    const entry = cities.get(key) ?? { city: p.address.city, state: p.address.state, count: 0 };
    entry.count += 1;
    cities.set(key, entry);
  }
  const citySuggestions: Suggestion[] = [...cities.values()]
    .filter((c) => c.city.toLowerCase().includes(lower) || c.state.toLowerCase() === lower)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((c) => ({ kind: 'city', id: `city:${c.city}`, label: `${c.city}, ${c.state}`, city: c.city, count: c.count }));
  const propertySuggestions: Suggestion[] = properties
    .slice(0, 5)
    .map((p) => ({ kind: 'property', id: `p:${p.id}`, label: p.title, property: p }));
  return [{ kind: 'query', id: 'query', label: `Search for “${q}”`, q }, ...citySuggestions, ...propertySuggestions];
}

export function SearchBar({
  initialValue = '',
  onSubmit,
  placeholder = 'City, neighborhood, address or keyword',
  size = 'md',
  autoFocus = false,
  className,
}: SearchBarProps) {
  const navigate = useNavigate();
  const listId = useId();
  const rootRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initialValue);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const debounced = useDebounce(value.trim(), 250);

  useEffect(() => setValue(initialValue), [initialValue]);

  const { data, loading } = useAsync(
    (signal) =>
      debounced.length >= MIN_CHARS
        ? api.properties.search({ q: debounced, pageSize: 8 }, signal).then((r) => r.items)
        : Promise.resolve([] as Property[]),
    [debounced],
  );

  const suggestions = useMemo(() => buildSuggestions(debounced, data ?? []), [debounced, data]);
  const showList = open && value.trim().length >= MIN_CHARS && suggestions.length > 0;

  useOnClickOutside(rootRef, () => setOpen(false), open);
  useEffect(() => setActiveIndex(-1), [suggestions]);

  const submit = (v: SearchSubmitValue) => {
    setOpen(false);
    inputRef.current?.blur();
    if (onSubmit) onSubmit(v);
    else navigate(ROUTES.search(v));
  };

  const pick = (s: Suggestion) => {
    if (s.kind === 'property') {
      setOpen(false);
      navigate(ROUTES.property(s.property.slug));
    } else if (s.kind === 'city') {
      setValue(s.city);
      submit({ city: s.city });
    } else {
      submit({ q: s.q });
    }
  };

  const onFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (showList && activeIndex >= 0) {
      pick(suggestions[activeIndex]);
      return;
    }
    const q = value.trim();
    submit(q ? { q } : {});
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((i) => (suggestions.length ? (i + 1) % suggestions.length : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (suggestions.length ? (i <= 0 ? suggestions.length - 1 : i - 1) : -1));
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <form
      ref={rootRef}
      role="search"
      className={cn('search-bar', `search-bar--${size}`, className)}
      onSubmit={onFormSubmit}
    >
      <div className="search-bar__field">
        <Icon name="search" size={size === 'lg' ? 22 : 18} className="search-bar__icon" />
        <input
          ref={inputRef}
          className="search-bar__input"
          type="search"
          value={value}
          placeholder={placeholder}
          aria-label="Search properties"
          autoFocus={autoFocus}
          autoComplete="off"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        {loading && value.trim().length >= MIN_CHARS && <span className="search-bar__loading" aria-hidden="true" />}
        <Button type="submit" size={size === 'lg' ? 'lg' : 'md'} className="search-bar__submit">
          Search
        </Button>
      </div>

      {showList && (
        <ul id={listId} role="listbox" className="search-bar__suggestions">
          {suggestions.map((s, i) => (
            <li
              key={s.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === activeIndex}
              className={cn('search-bar__suggestion', { 'search-bar__suggestion--active': i === activeIndex })}
              onMouseEnter={() => setActiveIndex(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(s)}
            >
              <Icon name={s.kind === 'city' ? 'map-pin' : s.kind === 'property' ? 'home' : 'search'} size={16} />
              <span className="search-bar__suggestion-label truncate">{s.label}</span>
              {s.kind === 'city' && <span className="search-bar__suggestion-meta">{s.count}+ listings</span>}
              {s.kind === 'property' && (
                <span className="search-bar__suggestion-meta">
                  {formatPrice(s.property.price, s.property.listingType)} · {s.property.address.city}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
