import { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar, IconButton, Rating } from '@/components/ui';
import { useIntersectionObserver } from '@/hooks';
import { cn } from '@/utils/classNames';
import '@/styles/features.css';

export interface Testimonial {
  id: string;
  name: string;
  role: string;
  location: string;
  rating: number;
  quote: string;
}

/** Fictional customer stories for the marketing page. */
export const TESTIMONIALS: Testimonial[] = [
  {
    id: 't1',
    name: 'Maya Okafor',
    role: 'First-time buyer',
    location: 'Austin, TX',
    rating: 5,
    quote:
      'The side-by-side compare made it obvious which condo was the better value. We toured two homes on a Saturday and had an offer in by Monday.',
  },
  {
    id: 't2',
    name: 'Daniel Brooks',
    role: 'Relocating renter',
    location: 'Denver, CO',
    rating: 5,
    quote:
      'I moved from out of state and booked video tours through the app. My agent answered every message the same day.',
  },
  {
    id: 't3',
    name: 'Priya & Sam Lindqvist',
    role: 'Growing family',
    location: 'Seattle, WA',
    rating: 4,
    quote:
      'Saved searches were a lifesaver. We got an alert the morning a four-bedroom hit the market and were the first to see it.',
  },
  {
    id: 't4',
    name: 'Luis Herrera',
    role: 'Investor',
    location: 'Miami, FL',
    rating: 5,
    quote:
      'The mortgage calculator and amortization table let me run numbers on three properties before I even called a lender.',
  },
  {
    id: 't5',
    name: 'Grace Whitfield',
    role: 'Downsizing',
    location: 'Nashville, TN',
    rating: 5,
    quote: 'Clean, simple, no pressure. I filtered for single-level homes near downtown and found exactly what I wanted.',
  },
];

const AUTOPLAY_MS = 7000;

export interface TestimonialsProps {
  items?: Testimonial[];
  className?: string;
}

export function Testimonials({ items = TESTIMONIALS, className }: TestimonialsProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const trackRef = useRef<HTMLUListElement>(null);
  const { ref: sectionRef, isIntersecting } = useIntersectionObserver<HTMLElement>({ threshold: 0.3 });
  const count = items.length;

  const goTo = useCallback(
    (i: number) => {
      const next = ((i % count) + count) % count;
      setIndex(next);
      const track = trackRef.current;
      const card = track?.children[next] as HTMLElement | undefined;
      if (track && card) track.scrollTo({ left: card.offsetLeft - track.offsetLeft, behavior: 'smooth' });
    },
    [count],
  );

  // Autoplay while visible, not hovered, and the user hasn't asked for reduced motion.
  useEffect(() => {
    if (paused || !isIntersecting || count < 2) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setTimeout(() => goTo(index + 1), AUTOPLAY_MS);
    return () => window.clearTimeout(t);
  }, [index, paused, isIntersecting, count, goTo]);

  // Keep the dot indicator in sync when the user swipes the track manually.
  const onScroll = () => {
    const track = trackRef.current;
    if (!track) return;
    const cards = Array.from(track.children) as HTMLElement[];
    const left = track.scrollLeft;
    let closest = 0;
    let best = Infinity;
    cards.forEach((c, i) => {
      const d = Math.abs(c.offsetLeft - track.offsetLeft - left);
      if (d < best) {
        best = d;
        closest = i;
      }
    });
    if (closest !== index) setIndex(closest);
  };

  if (count === 0) return null;

  return (
    <section
      ref={sectionRef}
      className={cn('section home-section testimonials', className)}
      aria-labelledby="testimonials-title"
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="container">
        <div className="home-section__header">
          <div>
            <span className="home-section__eyebrow">Stories</span>
            <h2 id="testimonials-title" className="home-section__title">
              People who found their place
            </h2>
          </div>
          <div className="cluster">
            <IconButton icon="chevron-left" label="Previous story" variant="outline" onClick={() => goTo(index - 1)} />
            <IconButton icon="chevron-right" label="Next story" variant="outline" onClick={() => goTo(index + 1)} />
          </div>
        </div>

        <ul ref={trackRef} className="testimonials__track" onScroll={onScroll}>
          {items.map((t, i) => (
            <li
              key={t.id}
              className={cn('testimonials__card', { 'testimonials__card--active': i === index })}
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
            >
              <Rating value={t.rating} />
              <blockquote className="testimonials__quote">“{t.quote}”</blockquote>
              <figure className="testimonials__author">
                <Avatar name={t.name} size="md" />
                <figcaption>
                  <strong>{t.name}</strong>
                  <span>
                    {t.role} · {t.location}
                  </span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>

        <div className="testimonials__dots" role="tablist" aria-label="Choose a story">
          {items.map((t, i) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Story ${i + 1}`}
              className={cn('testimonials__dot', { 'testimonials__dot--active': i === index })}
              onClick={() => goTo(i)}
            />
          ))}
        </div>
        <p className="testimonials__disclaimer text-xs text-subtle">Illustrative stories; names are fictional.</p>
      </div>
    </section>
  );
}
