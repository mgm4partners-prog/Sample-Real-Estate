import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Paginated, AgentProfile } from '@shared';
import { api } from '@/api';
import { getErrorMessage } from '@/api/http';
import { Button, EmptyState, Input, Pagination } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { ROUTES } from '@/App';
import { useAuth } from '@/context/AuthContext';
import { useAsync, useDebounce } from '@/hooks';
import { AgentCard, AgentCardSkeleton } from '@/features/agents';
import { SHOWCASE_CITIES } from '@/features/home';
import { cn } from '@/utils/classNames';
import { formatNumber } from '@/utils/format';
import '@/styles/features.css';

const PAGE_SIZE = 12;

export interface AgentDirectoryQuery {
  q: string;
  city: string;
  page: number;
}

export function readAgentQuery(sp: URLSearchParams): AgentDirectoryQuery {
  const page = Number(sp.get('page'));
  return {
    q: sp.get('q')?.trim() ?? '',
    city: sp.get('city')?.trim() ?? '',
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export function writeAgentQuery(q: AgentDirectoryQuery): URLSearchParams {
  const sp = new URLSearchParams();
  if (q.q) sp.set('q', q.q);
  if (q.city) sp.set('city', q.city);
  if (q.page > 1) sp.set('page', String(q.page));
  return sp;
}

export default function AgentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = readAgentQuery(searchParams);
  const { hasRole, isAuthenticated } = useAuth();

  const [text, setText] = useState(query.q);
  const [cityText, setCityText] = useState(query.city);
  const debouncedText = useDebounce(text.trim(), 350);

  const update = (patch: Partial<AgentDirectoryQuery>, replace = false) => {
    const next = { ...query, ...patch };
    if (!('page' in patch)) next.page = 1;
    setSearchParams(writeAgentQuery(next), { replace });
  };

  // Typing in the name box updates the URL after a pause (replace, so history isn't spammed).
  useEffect(() => {
    if (debouncedText !== query.q) update({ q: debouncedText }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedText]);

  // Keep inputs in sync on back/forward navigation.
  useEffect(() => setText(query.q), [query.q]);
  useEffect(() => setCityText(query.city), [query.city]);

  const { data, loading, error, reload } = useAsync(
    (signal) =>
      api.agents.list(
        { q: query.q || undefined, city: query.city || undefined, page: query.page, pageSize: PAGE_SIZE },
        signal,
      ),
    [query.q, query.city, query.page],
  );
  const [last, setLast] = useState<Paginated<AgentProfile> | undefined>();
  useEffect(() => {
    if (data) setLast(data);
  }, [data]);
  const result = data ?? last;

  const onCitySubmit = (e: FormEvent) => {
    e.preventDefault();
    update({ city: cityText.trim(), q: text.trim() });
  };

  const hasFilters = !!(query.q || query.city);

  return (
    <PageContainer
      title="Find a real estate agent"
      subtitle="Browse local experts, read verified reviews and reach out directly."
      breadcrumbs={[{ label: 'Home', to: ROUTES.home }, { label: 'Agents' }]}
      actions={
        hasRole('agent') ? (
          <Button variant="outline" size="sm" to={ROUTES.settings}>
            Edit my agent profile
          </Button>
        ) : !isAuthenticated ? (
          <Button variant="outline" size="sm" to={ROUTES.register}>
            Join as an agent
          </Button>
        ) : undefined
      }
    >
      <div className="agents-page">
        <form className="agents-page__search surface" onSubmit={onCitySubmit} role="search">
          <Input
            label="Agent or agency name"
            leftIcon="search"
            placeholder="e.g. Harbor Realty"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Input
            label="City"
            leftIcon="map-pin"
            placeholder="Any city"
            value={cityText}
            onChange={(e) => setCityText(e.target.value)}
            list="agent-city-options"
          />
          <datalist id="agent-city-options">
            {SHOWCASE_CITIES.map((c) => (
              <option key={c.city} value={c.city} />
            ))}
          </datalist>
          <Button type="submit" className="agents-page__submit">
            Search
          </Button>
        </form>

        <div className="agents-page__cities" role="group" aria-label="Popular cities">
          {SHOWCASE_CITIES.map((c) => {
            const active = query.city.toLowerCase() === c.city.toLowerCase();
            return (
              <button
                key={c.city}
                type="button"
                className={cn('chip', { 'chip--active': active })}
                aria-pressed={active}
                onClick={() => update({ city: active ? '' : c.city })}
              >
                {c.city}
              </button>
            );
          })}
        </div>

        <div className="agents-page__meta">
          <p className="text-sm text-muted" aria-live="polite">
            {result
              ? `${formatNumber(result.total)} ${result.total === 1 ? 'agent' : 'agents'}${query.city ? ` serving ${query.city}` : ''}`
              : 'Loading agents…'}
          </p>
          {hasFilters && (
            <Button variant="link" size="sm" onClick={() => setSearchParams(new URLSearchParams())}>
              Clear filters
            </Button>
          )}
        </div>

        {error ? (
          <EmptyState
            icon="alert"
            title="Could not load agents"
            description={getErrorMessage(error)}
            action={
              <Button variant="outline" onClick={() => void reload()}>
                Try again
              </Button>
            }
          />
        ) : !result && loading ? (
          <ul className="agents-page__grid" aria-busy="true">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i}>
                <AgentCardSkeleton />
              </li>
            ))}
          </ul>
        ) : result && result.items.length === 0 ? (
          <EmptyState
            icon="user"
            title="No agents found"
            description="Try a different name or a nearby city."
            action={
              hasFilters ? (
                <Button variant="outline" onClick={() => setSearchParams(new URLSearchParams())}>
                  Show all agents
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul className={cn('agents-page__grid', { 'agents-page__grid--refreshing': loading })} aria-busy={loading}>
            {result?.items.map((agent) => (
              <li key={agent.id}>
                <AgentCard agent={agent} />
              </li>
            ))}
          </ul>
        )}

        {result && (
          <Pagination
            page={query.page}
            totalPages={result.totalPages}
            onChange={(page) => {
              update({ page });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </div>
    </PageContainer>
  );
}
