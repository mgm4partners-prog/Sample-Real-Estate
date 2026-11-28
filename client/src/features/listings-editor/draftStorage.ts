import { useEffect, useRef, useState } from 'react';
import { isDraftPristine, isListingDraft, type EditorStepId, type ListingDraft } from './validation';

const PREFIX = 'estatehub.listingDraft.';

export interface StoredDraft {
  draft: ListingDraft;
  step: EditorStepId;
  savedAt: string;
}

/** Storage key for a new listing ("new") or an existing one (its id), scoped per user. */
export function draftKey(userId: string | undefined, listingId: string | undefined): string {
  return `${PREFIX}${userId ?? 'anon'}.${listingId ?? 'new'}`;
}

/** Read a saved draft; any storage or parse failure is treated as "no draft". */
export function loadDraft(key: string): StoredDraft | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDraft>;
    if (!parsed || !isListingDraft(parsed.draft) || typeof parsed.savedAt !== 'string') return null;
    return { draft: parsed.draft, step: parsed.step ?? 'basics', savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

export function saveDraft(key: string, value: StoredDraft): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // Quota exceeded or storage disabled (private mode): autosave is best-effort.
    return false;
  }
}

export function clearDraft(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* storage unavailable */
  }
}

export type AutosaveState = 'idle' | 'saving' | 'saved' | 'error';

/**
 * Debounced localStorage autosave. Skips pristine drafts and pauses while `enabled` is false
 * (e.g. until the initial load or a restore decision has happened).
 */
export function useDraftAutosave(
  key: string,
  draft: ListingDraft,
  step: EditorStepId,
  enabled: boolean,
  delayMs = 800,
): { state: AutosaveState; savedAt: string | null } {
  const [state, setState] = useState<AutosaveState>('idle');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const first = useRef(true);

  useEffect(() => {
    if (!enabled) return;
    // Don't write on the very first enabled render: nothing has changed yet.
    if (first.current) {
      first.current = false;
      return;
    }
    if (isDraftPristine(draft)) return;
    setState('saving');
    const timer = window.setTimeout(() => {
      const at = new Date().toISOString();
      if (saveDraft(key, { draft, step, savedAt: at })) {
        setSavedAt(at);
        setState('saved');
      } else {
        setState('error');
      }
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [key, draft, step, enabled, delayMs]);

  return { state, savedAt };
}
