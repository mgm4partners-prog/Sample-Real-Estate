import { useState, type FormEvent } from 'react';
import type { SavedSearch } from '@shared/types';
import { api, getErrorMessage } from '@/api';
import { Button, Card, Checkbox, EmptyState, IconButton, Input, PageLoader } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { useToast } from '@/context/ToastContext';
import { useAsync } from '@/hooks';
import { ROUTES } from '@/App';
import { ConfirmDialog } from '@/features/dashboard';
import { deriveFilterChips } from '@/features/search/filterUtils';
import { formatDate, pluralize } from '@/utils/format';
import { SORT_LABELS } from '@/utils/labels';

function SavedSearchRow({
  search,
  onToggleAlerts,
  onRename,
  onDelete,
}: {
  search: SavedSearch;
  onToggleAlerts: (s: SavedSearch) => Promise<void>;
  onRename: (s: SavedSearch, name: string) => Promise<boolean>;
  onDelete: (s: SavedSearch) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(search.name);
  const [busy, setBusy] = useState(false);
  const chips = deriveFilterChips(search.params);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || trimmed === search.name) {
      setEditing(false);
      setName(search.name);
      return;
    }
    setBusy(true);
    const ok = await onRename(search, trimmed);
    setBusy(false);
    if (ok) setEditing(false);
  };

  const toggle = async () => {
    setBusy(true);
    await onToggleAlerts(search);
    setBusy(false);
  };

  return (
    <Card className="saved-search-card" padded>
      <div className="saved-search-card__head">
        {editing ? (
          <form className="saved-search-card__rename" onSubmit={submit}>
            <Input
              label="Search name"
              value={name}
              maxLength={80}
              autoFocus
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setEditing(false);
                  setName(search.name);
                }
              }}
            />
            <Button type="submit" size="sm" loading={busy}>Save</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => { setEditing(false); setName(search.name); }}>
              Cancel
            </Button>
          </form>
        ) : (
          <>
            <h2 className="saved-search-card__name">{search.name}</h2>
            <div className="cluster cluster--nowrap">
              <IconButton icon="edit" label={`Rename ${search.name}`} variant="ghost" size="sm" onClick={() => setEditing(true)} />
              <IconButton icon="trash" label={`Delete ${search.name}`} variant="ghost" size="sm" onClick={() => onDelete(search)} />
            </div>
          </>
        )}
      </div>
      <div className="saved-search-card__chips">
        {chips.length > 0 ? chips.map((c) => <span key={c.id} className="chip">{c.label}</span>) : <span className="text-sm text-muted">All homes</span>}
        {search.params.sort && <span className="chip">Sort: {SORT_LABELS[search.params.sort]}</span>}
      </div>
      <div className="saved-search-card__foot">
        <Checkbox
          label="Email alerts"
          description="Get notified when new homes match"
          checked={search.alertsEnabled}
          disabled={busy}
          onChange={() => void toggle()}
        />
        <div className="cluster">
          <span className="text-xs text-muted">Saved {formatDate(search.createdAt)}</span>
          <Button size="sm" to={ROUTES.search(search.params)} rightIcon="chevron-right">Run search</Button>
        </div>
      </div>
    </Card>
  );
}

export default function SavedSearchesPage() {
  const toast = useToast();
  const { data, loading, error, reload, setData } = useAsync(() => api.savedSearches.list(), []);
  const [toDelete, setToDelete] = useState<SavedSearch | null>(null);

  const replace = (updated: SavedSearch) => setData((list) => list?.map((s) => (s.id === updated.id ? updated : s)));

  const toggleAlerts = async (s: SavedSearch) => {
    const next = !s.alertsEnabled;
    replace({ ...s, alertsEnabled: next });
    try {
      replace(await api.savedSearches.update(s.id, { alertsEnabled: next }));
      toast.success(next ? `Alerts on for “${s.name}”` : `Alerts off for “${s.name}”`);
    } catch (e) {
      replace(s);
      toast.error(getErrorMessage(e, 'Could not update alerts'));
    }
  };

  const rename = async (s: SavedSearch, name: string) => {
    try {
      replace(await api.savedSearches.update(s.id, { name }));
      toast.success('Search renamed');
      return true;
    } catch (e) {
      toast.error(getErrorMessage(e, 'Could not rename'));
      return false;
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    try {
      await api.savedSearches.remove(toDelete.id);
      setData((list) => list?.filter((s) => s.id !== toDelete.id));
      toast.success('Saved search deleted');
      setToDelete(null);
    } catch (e) {
      toast.error(getErrorMessage(e, 'Could not delete'));
    }
  };

  const list = [...(data ?? [])].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const alerts = list.filter((s) => s.alertsEnabled).length;

  return (
    <PageContainer
      title="Saved searches"
      subtitle={data ? `${pluralize(list.length, 'search', 'searches')} · ${alerts} with alerts` : undefined}
      size="lg"
      actions={<Button to={ROUTES.search()} leftIcon="search" variant="secondary">New search</Button>}
    >
      <div className="dashboard-page">
        {loading && !data ? (
          <PageLoader />
        ) : error ? (
          <EmptyState icon="alert" title="Could not load saved searches" description={error.message}
            action={<Button onClick={() => void reload()}>Try again</Button>} />
        ) : list.length === 0 ? (
          <EmptyState
            icon="search"
            title="No saved searches yet"
            description="Run a search, then choose “Save search” to get alerts when new homes match."
            action={<Button to={ROUTES.search()} leftIcon="search">Start searching</Button>}
          />
        ) : (
          <div className="saved-search-grid">
            {list.map((s) => (
              <SavedSearchRow key={s.id} search={s} onToggleAlerts={toggleAlerts} onRename={rename} onDelete={setToDelete} />
            ))}
          </div>
        )}
      </div>
      <ConfirmDialog
        open={!!toDelete}
        title="Delete saved search?"
        description={toDelete ? `“${toDelete.name}” and its alerts will be removed.` : undefined}
        confirmLabel="Delete"
        danger
        onClose={() => setToDelete(null)}
        onConfirm={remove}
      />
    </PageContainer>
  );
}
