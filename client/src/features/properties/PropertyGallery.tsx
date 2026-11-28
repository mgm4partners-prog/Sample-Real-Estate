import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import { createPortal } from 'react-dom';
import type { PropertyImage } from '@shared';
import { Icon, IconButton } from '@/components/ui';
import { cn } from '@/utils/classNames';

export interface PropertyGalleryProps {
  images: PropertyImage[];
  title: string;
  className?: string;
}

const SWIPE_THRESHOLD = 50;

function wrap(index: number, length: number): number {
  return ((index % length) + length) % length;
}

/** Track horizontal swipes and call prev/next. */
function useSwipe(onPrev: () => void, onNext: () => void) {
  const startX = useRef<number | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => {
      startX.current = e.touches[0]?.clientX ?? null;
    },
    onTouchEnd: (e: TouchEvent) => {
      if (startX.current === null) return;
      const dx = (e.changedTouches[0]?.clientX ?? startX.current) - startX.current;
      startX.current = null;
      if (Math.abs(dx) < SWIPE_THRESHOLD) return;
      if (dx > 0) onPrev();
      else onNext();
    },
  };
}

interface LightboxProps {
  images: PropertyImage[];
  index: number;
  title: string;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

function Lightbox({ images, index, title, onIndexChange, onClose }: LightboxProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const thumbsRef = useRef<HTMLDivElement>(null);
  const count = images.length;
  const prev = useCallback(() => onIndexChange(wrap(index - 1, count)), [index, count, onIndexChange]);
  const next = useCallback(() => onIndexChange(wrap(index + 1, count)), [index, count, onIndexChange]);
  const swipe = useSwipe(prev, next);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          prev();
          break;
        case 'ArrowRight':
          e.preventDefault();
          next();
          break;
        case 'Home':
          e.preventDefault();
          onIndexChange(0);
          break;
        case 'End':
          e.preventDefault();
          onIndexChange(count - 1);
          break;
        case 'Tab': {
          // Keep focus inside the dialog.
          const focusables = dialogRef.current?.querySelectorAll<HTMLElement>('button, [tabindex="0"]');
          if (!focusables || focusables.length === 0) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
          break;
        }
        default:
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prev, next, onClose, onIndexChange, count]);

  // Keep the active thumbnail in view.
  useEffect(() => {
    const active = thumbsRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    active?.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [index]);

  // Preload neighbours for snappy navigation.
  useEffect(() => {
    [wrap(index - 1, count), wrap(index + 1, count)].forEach((i) => {
      const img = new Image();
      img.src = images[i].url;
    });
  }, [index, count, images]);

  const current = images[index];

  return createPortal(
    <div
      ref={dialogRef}
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`${title} photos`}
      tabIndex={-1}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="lightbox__topbar">
        <span className="lightbox__counter" aria-live="polite">
          {index + 1} / {count}
        </span>
        <IconButton icon="close" label="Close gallery" variant="ghost" className="lightbox__close" onClick={onClose} />
      </div>

      <div className="lightbox__stage" {...swipe}>
        {count > 1 && (
          <IconButton icon="chevron-left" label="Previous photo" className="lightbox__nav lightbox__nav--prev" onClick={prev} />
        )}
        <figure className="lightbox__figure">
          <img key={current.id} src={current.url} alt={current.caption || `${title} photo ${index + 1}`} className="lightbox__image" />
          {current.caption && <figcaption className="lightbox__caption">{current.caption}</figcaption>}
        </figure>
        {count > 1 && (
          <IconButton icon="chevron-right" label="Next photo" className="lightbox__nav lightbox__nav--next" onClick={next} />
        )}
      </div>

      {count > 1 && (
        <div className="lightbox__thumbs" ref={thumbsRef}>
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              className={cn('lightbox__thumb', { 'lightbox__thumb--active': i === index })}
              data-active={i === index}
              aria-label={`Show photo ${i + 1}`}
              aria-current={i === index}
              onClick={() => onIndexChange(i)}
            >
              <img src={img.url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}

export function PropertyGallery({ images, title, className }: PropertyGalleryProps) {
  const sorted = useMemo(() => [...images].sort((a, b) => a.order - b.order), [images]);
  const [active, setActive] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const count = sorted.length;

  useEffect(() => {
    if (active >= count) setActive(0);
  }, [active, count]);

  const prev = useCallback(() => setActive((i) => wrap(i - 1, count)), [count]);
  const next = useCallback(() => setActive((i) => wrap(i + 1, count)), [count]);
  const swipe = useSwipe(prev, next);

  if (count === 0) {
    return (
      <div className={cn('gallery gallery--empty', className)}>
        <Icon name="home" size={48} />
        <p>No photos available yet</p>
      </div>
    );
  }

  const current = sorted[Math.min(active, count - 1)];
  const side = sorted.filter((_, i) => i !== active).slice(0, 4);

  return (
    <section className={cn('gallery', className)} aria-label="Photo gallery">
      <div className="gallery__layout">
        <div
          className="gallery__main"
          {...swipe}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') prev();
            else if (e.key === 'ArrowRight') next();
            else if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setLightboxOpen(true);
            }
          }}
          tabIndex={0}
          role="button"
          aria-label={`Open photo ${active + 1} of ${count} in full screen`}
          onClick={() => setLightboxOpen(true)}
        >
          <img src={current.url} alt={current.caption || title} className="gallery__image" />
          {count > 1 && (
            <>
              <button
                type="button"
                className="gallery__arrow gallery__arrow--prev"
                aria-label="Previous photo"
                onClick={(e) => {
                  e.stopPropagation();
                  prev();
                }}
              >
                <Icon name="chevron-left" />
              </button>
              <button
                type="button"
                className="gallery__arrow gallery__arrow--next"
                aria-label="Next photo"
                onClick={(e) => {
                  e.stopPropagation();
                  next();
                }}
              >
                <Icon name="chevron-right" />
              </button>
            </>
          )}
          <span className="gallery__counter">
            {active + 1} / {count}
          </span>
        </div>

        {side.length > 0 && (
          <div className="gallery__side hide-mobile">
            {side.map((img, i) => {
              const realIndex = sorted.indexOf(img);
              const isLast = i === side.length - 1 && count > side.length + 1;
              return (
                <button
                  key={img.id}
                  type="button"
                  className="gallery__side-item"
                  onClick={() => {
                    setActive(realIndex);
                    if (isLast) setLightboxOpen(true);
                  }}
                  aria-label={isLast ? `View all ${count} photos` : `Show photo ${realIndex + 1}`}
                >
                  <img src={img.url} alt="" loading="lazy" />
                  {isLast && <span className="gallery__more">+{count - side.length - 1} photos</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {count > 1 && (
        <div className="gallery__thumbs show-mobile" role="tablist" aria-label="Photos">
          {sorted.map((img, i) => (
            <button
              key={img.id}
              type="button"
              role="tab"
              aria-selected={i === active}
              className={cn('gallery__thumb', { 'gallery__thumb--active': i === active })}
              onClick={() => setActive(i)}
            >
              <img src={img.url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}

      {lightboxOpen && (
        <Lightbox
          images={sorted}
          index={active}
          title={title}
          onIndexChange={setActive}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </section>
  );
}
