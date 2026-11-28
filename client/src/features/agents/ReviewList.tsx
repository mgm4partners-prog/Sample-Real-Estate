import { useMemo, useState } from 'react';
import type { Review } from '@shared';
import { Avatar, Button, EmptyState, Icon, Rating, Select } from '@/components/ui';
import { cn } from '@/utils/classNames';
import { formatDate, formatRelativeTime } from '@/utils/format';
import '@/styles/features.css';

export type ReviewSort = 'newest' | 'oldest' | 'highest' | 'lowest';

export interface ReviewListProps {
  reviews: Review[];
  /** Number of reviews visible before "Show more". */
  initialCount?: number;
  /** Hide the rating distribution summary. */
  hideSummary?: boolean;
  className?: string;
}

const SORT_OPTIONS: Array<{ value: ReviewSort; label: string }> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'highest', label: 'Highest rated' },
  { value: 'lowest', label: 'Lowest rated' },
];

const LONG_COMMENT = 280;

export interface RatingSummary {
  average: number;
  count: number;
  /** Index 0 = 1 star ... index 4 = 5 stars. */
  distribution: [number, number, number, number, number];
}

export function summarizeReviews(reviews: Review[]): RatingSummary {
  const distribution: RatingSummary['distribution'] = [0, 0, 0, 0, 0];
  let sum = 0;
  for (const r of reviews) {
    const stars = Math.min(5, Math.max(1, Math.round(r.rating)));
    distribution[stars - 1] += 1;
    sum += r.rating;
  }
  return {
    average: reviews.length ? Math.round((sum / reviews.length) * 10) / 10 : 0,
    count: reviews.length,
    distribution,
  };
}

export function sortReviews(reviews: Review[], sort: ReviewSort): Review[] {
  const time = (r: Review) => new Date(r.createdAt).getTime();
  const copy = [...reviews];
  switch (sort) {
    case 'oldest':
      return copy.sort((a, b) => time(a) - time(b));
    case 'highest':
      return copy.sort((a, b) => b.rating - a.rating || time(b) - time(a));
    case 'lowest':
      return copy.sort((a, b) => a.rating - b.rating || time(b) - time(a));
    default:
      return copy.sort((a, b) => time(b) - time(a));
  }
}

function ReviewItem({ review }: { review: Review }) {
  const [expanded, setExpanded] = useState(false);
  const long = review.comment.length > LONG_COMMENT;
  const text = long && !expanded ? `${review.comment.slice(0, LONG_COMMENT).trimEnd()}…` : review.comment;
  const author = review.author?.name ?? 'Verified buyer';

  return (
    <li className="review">
      <div className="review__header">
        <Avatar src={review.author?.avatarUrl ?? undefined} name={author} size="sm" />
        <div className="review__meta">
          <strong className="review__author">{author}</strong>
          <time className="review__date" dateTime={review.createdAt} title={formatDate(review.createdAt)}>
            {formatRelativeTime(review.createdAt)}
          </time>
        </div>
        <Rating value={review.rating} className="review__rating" />
      </div>
      <p className="review__comment">{text}</p>
      {long && (
        <Button variant="link" size="sm" onClick={() => setExpanded((e) => !e)}>
          {expanded ? 'Show less' : 'Read more'}
        </Button>
      )}
    </li>
  );
}

export function ReviewList({ reviews, initialCount = 5, hideSummary = false, className }: ReviewListProps) {
  const [sort, setSort] = useState<ReviewSort>('newest');
  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [visible, setVisible] = useState(initialCount);

  const summary = useMemo(() => summarizeReviews(reviews), [reviews]);
  const sorted = useMemo(() => {
    const filtered = starFilter ? reviews.filter((r) => Math.round(r.rating) === starFilter) : reviews;
    return sortReviews(filtered, sort);
  }, [reviews, sort, starFilter]);

  if (reviews.length === 0) {
    return (
      <EmptyState
        icon="star"
        title="No reviews yet"
        description="Worked with this agent? Be the first to share your experience."
        className={className}
      />
    );
  }

  const max = Math.max(...summary.distribution, 1);

  return (
    <div className={cn('review-list', className)}>
      {!hideSummary && (
        <div className="review-list__summary">
          <div className="review-list__average">
            <span className="review-list__average-value">{summary.average.toFixed(1)}</span>
            <Rating value={summary.average} />
            <span className="text-sm text-muted">
              {summary.count} {summary.count === 1 ? 'review' : 'reviews'}
            </span>
          </div>
          <ul className="review-list__bars" aria-label="Rating distribution">
            {[5, 4, 3, 2, 1].map((stars) => {
              const n = summary.distribution[stars - 1];
              const active = starFilter === stars;
              return (
                <li key={stars}>
                  <button
                    type="button"
                    className={cn('review-list__bar-row', { 'review-list__bar-row--active': active })}
                    onClick={() => {
                      setStarFilter(active ? null : stars);
                      setVisible(initialCount);
                    }}
                    aria-pressed={active}
                    disabled={n === 0}
                    aria-label={`${stars} star: ${n} ${n === 1 ? 'review' : 'reviews'}${active ? ' (filtered)' : ''}`}
                  >
                    <span className="review-list__bar-label">
                      {stars}
                      <Icon name="star-filled" size={12} />
                    </span>
                    <span className="review-list__bar">
                      <span className="review-list__bar-fill" style={{ width: `${(n / max) * 100}%` }} />
                    </span>
                    <span className="review-list__bar-count">{n}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="review-list__toolbar">
        <span className="text-sm text-muted" aria-live="polite">
          {starFilter ? `Showing ${sorted.length} ${starFilter}-star` : `Showing ${Math.min(visible, sorted.length)} of ${sorted.length}`}
        </span>
        <Select
          aria-label="Sort reviews"
          options={SORT_OPTIONS}
          value={sort}
          onChange={(e) => setSort(e.target.value as ReviewSort)}
          className="review-list__sort"
        />
      </div>

      <ul className="review-list__items">
        {sorted.slice(0, visible).map((r) => (
          <ReviewItem key={r.id} review={r} />
        ))}
      </ul>

      {visible < sorted.length && (
        <Button variant="outline" fullWidth onClick={() => setVisible((v) => v + initialCount)}>
          Show more reviews ({sorted.length - visible} remaining)
        </Button>
      )}
    </div>
  );
}
