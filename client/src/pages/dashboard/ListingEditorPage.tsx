import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, getErrorMessage, getFieldErrors, isAbortError } from '@/api';
import { Button, EmptyState, PageLoader } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ROUTES } from '@/App';
import {
  AmenitiesStep,
  BasicsStep,
  DetailsStep,
  EDITOR_STEPS,
  LocationStep,
  PhotosStep,
  ReviewStep,
  WizardProgress,
  clearDraft,
  completion,
  createEmptyDraft,
  draftKey,
  draftToInput,
  firstInvalidStep,
  hasErrors,
  loadDraft,
  propertyToDraft,
  useDraftAutosave,
  validateDraft,
  validateStep,
  type EditorStepId,
  type ListingDraft,
  type ListingErrors,
  type StoredDraft,
} from '@/features/listings-editor';
import { formatRelativeTime } from '@/utils/format';

type LoadState = 'loading' | 'ready' | 'error';

export default function ListingEditorPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = !!id;
  const navigate = useNavigate();
  const toast = useToast();
  const { user, hasRole } = useAuth();
  const storageKey = draftKey(user?.id, id);

  const [draft, setDraft] = useState<ListingDraft>(createEmptyDraft);
  const [original, setOriginal] = useState<string>(() => JSON.stringify(createEmptyDraft()));
  const [step, setStep] = useState<EditorStepId>('basics');
  const [visited, setVisited] = useState<Set<EditorStepId>>(new Set(['basics']));
  const [serverErrors, setServerErrors] = useState<ListingErrors>({});
  const [showErrors, setShowErrors] = useState(false);
  const [loadState, setLoadState] = useState<LoadState>(isEdit ? 'loading' : 'ready');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [restorable, setRestorable] = useState<StoredDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState(isEdit ? 'Edit listing' : 'New listing');
  const savedRef = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Load the listing (edit) and check for an autosaved draft.
  useEffect(() => {
    const controller = new AbortController();
    savedRef.current = false;
    setStep('basics');
    setVisited(new Set(['basics']));
    setShowErrors(false);
    setServerErrors({});
    const stored = loadDraft(storageKey);

    if (!isEdit) {
      const empty = createEmptyDraft();
      setDraft(empty);
      setOriginal(JSON.stringify(empty));
      setRestorable(stored);
      setLoadState('ready');
      setTitle('New listing');
      return () => controller.abort();
    }

    setLoadState('loading');
    api.properties
      .get(id!, controller.signal)
      .then((property) => {
        const loaded = propertyToDraft(property);
        setDraft(loaded);
        setOriginal(JSON.stringify(loaded));
        setTitle(`Edit “${property.title}”`);
        // Only offer the autosave if it differs from what's on the server and is newer.
        setRestorable(
          stored &&
            JSON.stringify(stored.draft) !== JSON.stringify(loaded) &&
            new Date(stored.savedAt).getTime() > new Date(property.updatedAt).getTime()
            ? stored
            : null,
        );
        setLoadState('ready');
      })
      .catch((e: unknown) => {
        if (isAbortError(e)) return;
        setLoadError(getErrorMessage(e, 'This listing could not be loaded.'));
        setLoadState('error');
      });
    return () => controller.abort();
  }, [id, isEdit, storageKey]);

  const dirty = loadState === 'ready' && JSON.stringify(draft) !== original;
  const autosave = useDraftAutosave(storageKey, draft, step, loadState === 'ready' && !restorable && dirty);

  // Warn before closing the tab with unsaved changes. In-app navigation is covered by the autosaved draft.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (savedRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  // Functional update: photo uploads patch the draft asynchronously.
  const update = useCallback((patch: Partial<ListingDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setServerErrors((e) => (Object.keys(e).length ? {} : e));
  }, []);

  const stepIndex = EDITOR_STEPS.findIndex((s) => s.id === step);
  const allErrors = useMemo(() => validateDraft(draft), [draft]);
  const invalidSteps = useMemo(() => {
    const set = new Set<EditorStepId>();
    for (const s of EDITOR_STEPS) if (s.id !== 'review' && hasErrors(validateStep(s.id, draft))) set.add(s.id);
    return set;
  }, [draft]);
  const percent = useMemo(() => completion(draft), [draft]);
  const clientErrors = useMemo(
    () => (step === 'review' ? allErrors : showErrors ? validateStep(step, draft) : {}),
    [step, allErrors, showErrors, draft],
  );
  const visibleErrors: ListingErrors = { ...clientErrors, ...serverErrors };

  const goTo = (next: EditorStepId) => {
    setStep(next);
    setVisited((v) => new Set(v).add(next));
    window.requestAnimationFrame(() => headingRef.current?.focus());
  };

  const goNext = () => {
    const stepErrors = validateStep(step, draft);
    if (hasErrors(stepErrors)) {
      setShowErrors(true);
      toast.error('Please fix the highlighted fields.');
      return;
    }
    setShowErrors(false);
    const next = EDITOR_STEPS[stepIndex + 1];
    if (next) goTo(next.id);
  };

  const goBack = () => {
    const prev = EDITOR_STEPS[stepIndex - 1];
    if (prev) goTo(prev.id);
  };

  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    const errs = validateDraft(draft);
    if (hasErrors(errs)) {
      setShowErrors(true);
      const bad = firstInvalidStep(errs);
      if (bad && step !== 'review') goTo(bad);
      toast.error('Some fields need attention before saving.');
      return;
    }
    setSaving(true);
    try {
      const input = draftToInput(draft);
      const saved = isEdit ? await api.properties.update(id!, input) : await api.properties.create(input);
      savedRef.current = true;
      clearDraft(storageKey);
      toast.success(isEdit ? 'Listing updated' : saved.status === 'draft' ? 'Draft saved' : 'Listing published');
      navigate(ROUTES.listings);
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      if (Object.keys(fieldErrors).length > 0) {
        setServerErrors(fieldErrors);
        const bad = firstInvalidStep(fieldErrors);
        if (bad) goTo(bad);
      }
      toast.error(getErrorMessage(err, 'Could not save the listing'));
    } finally {
      setSaving(false);
    }
  };

  const restore = () => {
    if (!restorable) return;
    setDraft(restorable.draft);
    const target = restorable.step;
    setRestorable(null);
    const idx = EDITOR_STEPS.findIndex((s) => s.id === target);
    setVisited(new Set(EDITOR_STEPS.slice(0, idx + 1).map((s) => s.id)));
    setStep(target);
    toast.info('Draft restored');
  };

  const discardRestore = () => {
    clearDraft(storageKey);
    setRestorable(null);
  };

  if (loadState === 'loading') return <PageLoader />;
  if (loadState === 'error') {
    return (
      <PageContainer title="Edit listing" size="lg">
        <EmptyState
          icon="alert"
          title="Listing unavailable"
          description={loadError ?? undefined}
          action={<Button to={ROUTES.listings}>Back to listings</Button>}
        />
      </PageContainer>
    );
  }

  const stepProps = { draft, errors: visibleErrors, onChange: update };
  const current = EDITOR_STEPS[stepIndex];

  return (
    <PageContainer
      title={title}
      size="lg"
      breadcrumbs={[{ label: 'Dashboard', to: ROUTES.dashboard }, { label: 'Listings', to: ROUTES.listings }, { label: isEdit ? 'Edit' : 'New' }]}
      actions={
        <span className="listing-editor__autosave text-sm text-muted" aria-live="polite">
          {autosave.state === 'saving' && 'Saving draft…'}
          {autosave.state === 'saved' && autosave.savedAt && `Draft saved ${formatRelativeTime(autosave.savedAt)}`}
          {autosave.state === 'error' && 'Draft autosave unavailable'}
        </span>
      }
    >
      <div className="listing-editor">
        {restorable && (
          <div className="listing-editor__restore" role="status">
            <span>
              You have an unsaved draft from {formatRelativeTime(restorable.savedAt)}
              {restorable.draft.title ? ` (“${restorable.draft.title}”)` : ''}.
            </span>
            <div className="cluster">
              <Button size="sm" onClick={restore}>Restore draft</Button>
              <Button size="sm" variant="ghost" onClick={discardRestore}>Discard</Button>
            </div>
          </div>
        )}

        <div className="listing-editor__layout">
          <aside className="listing-editor__aside">
            <WizardProgress steps={EDITOR_STEPS} current={step} invalid={invalidSteps} visited={visited} onSelect={goTo} />
            <div className="listing-editor__completion">
              <div className="listing-editor__completion-row text-sm">
                <span>Completeness</span>
                <span className="font-semibold">{percent}%</span>
              </div>
              <div className="progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Listing completeness">
                <span className="progress__bar" style={{ width: `${percent}%` }} />
              </div>
            </div>
          </aside>

          <form className="listing-editor__main surface" onSubmit={save} noValidate>
            <header className="listing-editor__step-header">
              <p className="text-sm text-muted">Step {stepIndex + 1} of {EDITOR_STEPS.length}</p>
              <h2 className="listing-editor__step-title" ref={headingRef} tabIndex={-1}>{current.label}</h2>
              <p className="text-sm text-muted">{current.description}</p>
            </header>

            {step === 'basics' && <BasicsStep {...stepProps} canFeature={hasRole('admin')} />}
            {step === 'location' && <LocationStep {...stepProps} />}
            {step === 'details' && <DetailsStep {...stepProps} />}
            {step === 'amenities' && <AmenitiesStep {...stepProps} />}
            {step === 'photos' && <PhotosStep {...stepProps} />}
            {step === 'review' && <ReviewStep draft={draft} errors={visibleErrors} onEdit={goTo} />}

            <footer className="listing-editor__footer">
              <Button type="button" variant="ghost" onClick={goBack} disabled={stepIndex === 0} leftIcon="chevron-left">
                Back
              </Button>
              <div className="cluster">
                {step !== 'review' && (
                  <Button type="button" variant="outline" onClick={() => goTo('review')}>
                    Review
                  </Button>
                )}
                {step === 'review' ? (
                  <Button type="submit" loading={saving} disabled={hasErrors(allErrors)}>
                    {isEdit ? 'Save changes' : draft.status === 'draft' ? 'Save draft' : 'Publish listing'}
                  </Button>
                ) : (
                  <Button type="button" onClick={goNext} rightIcon="chevron-right">
                    Next
                  </Button>
                )}
              </div>
            </footer>
          </form>
        </div>
      </div>
    </PageContainer>
  );
}
