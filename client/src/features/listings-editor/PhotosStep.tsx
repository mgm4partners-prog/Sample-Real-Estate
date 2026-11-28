import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { api, getErrorMessage, ACCEPTED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from '@/api';
import { Button, Icon, IconButton, Spinner } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/utils/classNames';
import { LIMITS, moveItem, type DraftImage, type ListingDraft, type ListingErrors } from './validation';

interface PendingUpload {
  key: string;
  name: string;
  previewUrl: string;
  error?: string;
}

export interface PhotosStepProps {
  draft: ListingDraft;
  errors: ListingErrors;
  onChange: (patch: Partial<ListingDraft>) => void;
}

let uploadSeq = 0;
const nextKey = () => `upload-${Date.now().toString(36)}-${(uploadSeq++).toString(36)}`;

/** Upload, caption, reorder (drag-and-drop or keyboard buttons) and remove listing photos. */
export function PhotosStep({ draft, errors, onChange }: PhotosStepProps) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [dropActive, setDropActive] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  // Uploads finish asynchronously; keep the latest images list to append to.
  const imagesRef = useRef(draft.images);
  imagesRef.current = draft.images;

  const remaining = LIMITS.maxImages - draft.images.length - pending.length;

  const uploadFiles = async (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (images.length === 0) return;
    const accepted = images.slice(0, Math.max(0, remaining));
    if (accepted.length < images.length) {
      toast.warning(`Only ${LIMITS.maxImages} photos are allowed; ${images.length - accepted.length} skipped.`);
    }
    const jobs: PendingUpload[] = accepted.map((file) => ({
      key: nextKey(),
      name: file.name,
      previewUrl: URL.createObjectURL(file),
      error: !ACCEPTED_IMAGE_TYPES.includes(file.type)
        ? 'Unsupported format'
        : file.size > MAX_UPLOAD_BYTES
          ? 'Larger than 10 MB'
          : undefined,
    }));
    setPending((p) => [...p, ...jobs]);

    // Upload sequentially so the final order matches the selection order.
    for (let i = 0; i < accepted.length; i++) {
      const job = jobs[i];
      if (job.error) continue;
      try {
        const { url } = await api.uploads.image(accepted[i]);
        const image: DraftImage = { key: job.key, url, caption: '' };
        onChange({ images: [...imagesRef.current, image] });
        imagesRef.current = [...imagesRef.current, image];
        setPending((p) => p.filter((x) => x.key !== job.key));
        URL.revokeObjectURL(job.previewUrl);
      } catch (e) {
        setPending((p) => p.map((x) => (x.key === job.key ? { ...x, error: getErrorMessage(e, 'Upload failed') } : x)));
      }
    }
  };

  const dismissPending = (key: string) => {
    setPending((p) => {
      const job = p.find((x) => x.key === key);
      if (job) URL.revokeObjectURL(job.previewUrl);
      return p.filter((x) => x.key !== key);
    });
  };

  const onFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    void uploadFiles(files);
  };

  const isFileDrag = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files');

  const onZoneDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setDropActive(true);
  };

  const onZoneDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    setDropActive(false);
    void uploadFiles(Array.from(e.dataTransfer.files));
  };

  const update = (images: DraftImage[]) => onChange({ images });
  const move = (from: number, to: number) => update(moveItem(draft.images, from, to));
  const remove = (index: number) => update(draft.images.filter((_, i) => i !== index));
  const setCaption = (index: number, caption: string) =>
    update(draft.images.map((img, i) => (i === index ? { ...img, caption } : img)));

  // Reorder drag handlers (distinct from file drops: they carry no "Files" type).
  const onItemDragStart = (index: number) => (e: DragEvent<HTMLLIElement>) => {
    setDragIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
  };
  const onItemDragOver = (index: number) => (e: DragEvent<HTMLLIElement>) => {
    if (dragIndex === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (overIndex !== index) setOverIndex(index);
  };
  const onItemDrop = (index: number) => (e: DragEvent<HTMLLIElement>) => {
    if (dragIndex === null) return;
    e.preventDefault();
    e.stopPropagation();
    move(dragIndex, index);
    setDragIndex(null);
    setOverIndex(null);
  };
  const onItemDragEnd = () => {
    setDragIndex(null);
    setOverIndex(null);
  };

  return (
    <div className="listing-editor__fields">
      <div
        className={cn('photo-dropzone', dropActive && 'photo-dropzone--active')}
        onDragOver={onZoneDragOver}
        onDragLeave={() => setDropActive(false)}
        onDrop={onZoneDrop}
      >
        <Icon name="upload" size={28} />
        <p className="photo-dropzone__title">Drag photos here or</p>
        <Button
          type="button"
          variant="secondary"
          onClick={() => inputRef.current?.click()}
          disabled={remaining <= 0}
        >
          Choose files
        </Button>
        <p className="text-xs text-muted">
          JPEG, PNG, WebP or GIF up to 10 MB · {draft.images.length}/{LIMITS.maxImages} photos
        </p>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES.join(',')}
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={onFileInput}
        />
      </div>
      {errors.images && (
        <p className="field__error" role="alert">
          {errors.images}
        </p>
      )}

      {(draft.images.length > 0 || pending.length > 0) && (
        <>
          <p className="text-sm text-muted">
            Drag to reorder, or use the arrow buttons. The first photo is the cover image.
          </p>
          <ul className="photo-grid">
            {draft.images.map((img, index) => (
              <li
                key={img.key}
                className={cn(
                  'photo-grid__item',
                  index === 0 && 'photo-grid__item--cover',
                  dragIndex === index && 'photo-grid__item--dragging',
                  overIndex === index && dragIndex !== index && 'photo-grid__item--over',
                )}
                draggable
                onDragStart={onItemDragStart(index)}
                onDragOver={onItemDragOver(index)}
                onDrop={onItemDrop(index)}
                onDragEnd={onItemDragEnd}
              >
                <div className="photo-grid__thumb">
                  <img src={img.url} alt={img.caption || `Photo ${index + 1}`} loading="lazy" draggable={false} />
                  {index === 0 && <span className="photo-grid__cover-badge">Cover</span>}
                  <span className="photo-grid__position">{index + 1}</span>
                </div>
                <input
                  className="input input--sm photo-grid__caption"
                  value={img.caption}
                  maxLength={LIMITS.captionMax}
                  placeholder="Caption (optional)"
                  aria-label={`Caption for photo ${index + 1}`}
                  onChange={(e) => setCaption(index, e.target.value)}
                />
                {errors[`images.${index}.caption`] && (
                  <p className="field__error">{errors[`images.${index}.caption`]}</p>
                )}
                <div className="photo-grid__actions">
                  <IconButton
                    icon="chevron-left"
                    label={`Move photo ${index + 1} earlier`}
                    size="sm"
                    variant="ghost"
                    disabled={index === 0}
                    onClick={() => move(index, index - 1)}
                  />
                  <IconButton
                    icon="chevron-right"
                    label={`Move photo ${index + 1} later`}
                    size="sm"
                    variant="ghost"
                    disabled={index === draft.images.length - 1}
                    onClick={() => move(index, index + 1)}
                  />
                  {index !== 0 && (
                    <IconButton
                      icon="star"
                      label={`Make photo ${index + 1} the cover`}
                      size="sm"
                      variant="ghost"
                      onClick={() => move(index, 0)}
                    />
                  )}
                  <IconButton
                    icon="trash"
                    label={`Remove photo ${index + 1}`}
                    size="sm"
                    variant="ghost"
                    onClick={() => remove(index)}
                  />
                </div>
              </li>
            ))}
            {pending.map((job) => (
              <li key={job.key} className={cn('photo-grid__item photo-grid__item--pending', job.error && 'photo-grid__item--failed')}>
                <div className="photo-grid__thumb">
                  <img src={job.previewUrl} alt="" />
                  <div className="photo-grid__overlay">
                    {job.error ? <Icon name="alert" /> : <Spinner size="sm" label={`Uploading ${job.name}`} />}
                  </div>
                </div>
                <p className={cn('text-xs truncate', job.error ? 'text-danger' : 'text-muted')} title={job.name}>
                  {job.error ? `${job.name}: ${job.error}` : `Uploading ${job.name}…`}
                </p>
                {job.error && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => dismissPending(job.key)}>
                    Dismiss
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
