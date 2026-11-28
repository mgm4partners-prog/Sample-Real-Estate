import { useEffect, useState, type FormEvent } from 'react';
import type { PropertySearchParams, SavedSearch } from '@shared';
import { api } from '@/api';
import { getErrorMessage } from '@/api/http';
import { Button, Checkbox, Input, Modal } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { deriveFilterChips, suggestSearchName } from './filterUtils';

export interface SaveSearchModalProps {
  open: boolean;
  onClose: () => void;
  params: PropertySearchParams;
  onSaved?: (search: SavedSearch) => void;
}

const MAX_NAME = 80;

export function SaveSearchModal({ open, onClose, params, onSaved }: SaveSearchModalProps) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [alerts, setAlerts] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(suggestSearchName(params));
      setAlerts(true);
      setError(undefined);
    }
  }, [open, params]);

  const chips = deriveFilterChips(params);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Give your search a name');
      return;
    }
    if (trimmed.length > MAX_NAME) {
      setError(`Keep it under ${MAX_NAME} characters`);
      return;
    }
    // Saved searches never pin a page.
    const { page: _page, ...rest } = params;
    setSaving(true);
    try {
      const saved = await api.savedSearches.create({ name: trimmed, params: rest, alertsEnabled: alerts });
      toast.success(alerts ? "We'll email you when new matches are listed." : 'Search saved.', 'Search saved');
      onSaved?.(saved);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not save this search.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Save this search"
      description="Come back to it any time from your dashboard."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="save-search-form" loading={saving}>
            Save search
          </Button>
        </>
      }
    >
      <form id="save-search-form" className="save-search" onSubmit={onSubmit} noValidate>
        <Input
          label="Search name"
          value={name}
          maxLength={MAX_NAME}
          onChange={(e) => {
            setName(e.target.value);
            setError(undefined);
          }}
          error={error}
          autoFocus
        />
        <div className="save-search__summary">
          <span className="save-search__summary-label">Filters</span>
          {chips.length ? (
            <ul className="save-search__chips">
              {chips.map((c) => (
                <li key={c.id} className="save-search__chip">
                  {c.label}
                </li>
              ))}
            </ul>
          ) : (
            <span className="text-muted text-sm">All listings</span>
          )}
        </div>
        <Checkbox
          label="Email me new matches"
          description="Daily digest when new listings match these filters."
          checked={alerts}
          onChange={(e) => setAlerts(e.target.checked)}
        />
      </form>
    </Modal>
  );
}
