import { useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import type { Review } from '@shared';
import { api } from '@/api';
import { getErrorMessage, getFieldErrors } from '@/api/http';
import { Button, Rating, TextArea } from '@/components/ui';
import { ROUTES } from '@/App';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/utils/classNames';
import '@/styles/features.css';

export interface ReviewFormProps {
  agentId: string;
  agentName: string;
  onSubmitted?: (review: Review) => void;
  onCancel?: () => void;
  className?: string;
}

export const REVIEW_MIN = 20;
export const REVIEW_MAX = 1500;

export const RATING_HINTS: Record<number, string> = {
  1: 'Poor',
  2: 'Below expectations',
  3: 'Okay',
  4: 'Great',
  5: 'Outstanding',
};

export function validateReview(rating: number, comment: string): { rating?: string; comment?: string } {
  const errors: { rating?: string; comment?: string } = {};
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) errors.rating = 'Choose a rating from 1 to 5 stars';
  const text = comment.trim();
  if (text.length === 0) errors.comment = 'Tell others about your experience';
  else if (text.length < REVIEW_MIN) errors.comment = `Please write at least ${REVIEW_MIN} characters`;
  else if (text.length > REVIEW_MAX) errors.comment = `Keep it under ${REVIEW_MAX} characters`;
  return errors;
}

export function ReviewForm({ agentId, agentName, onSubmitted, onCancel, className }: ReviewFormProps) {
  const { isAuthenticated } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const [rating, setRating] = useState(0);
  const [hoverHint, setHoverHint] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [errors, setErrors] = useState<{ rating?: string; comment?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  if (!isAuthenticated) {
    return (
      <div className={cn('review-form review-form--signed-out', className)}>
        <p className="text-muted">Sign in to review {agentName}.</p>
        <Button to={ROUTES.login(location.pathname)} variant="outline" size="sm">
          Sign in
        </Button>
      </div>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = validateReview(rating, comment);
    setErrors(next);
    if (next.rating || next.comment) return;
    setSubmitting(true);
    try {
      const review = await api.agents.addReview(agentId, { rating, comment: comment.trim() });
      toast.success('Thanks for sharing your experience.', 'Review posted');
      setRating(0);
      setComment('');
      onSubmitted?.(review);
    } catch (err) {
      const fields = getFieldErrors(err);
      if (fields.rating || fields.comment) setErrors({ rating: fields.rating, comment: fields.comment });
      toast.error(getErrorMessage(err, 'Could not post your review.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className={cn('review-form', className)} onSubmit={submit} noValidate>
      <h3 className="review-form__title">Review {agentName}</h3>
      <div className="review-form__rating field">
        <span className="field__label" id="review-rating-label">
          Your rating
        </span>
        <div className="review-form__stars" aria-labelledby="review-rating-label">
          <Rating
            value={rating}
            onChange={(v: number) => {
              setRating(v);
              setErrors((prev) => ({ ...prev, rating: undefined }));
            }}
          />
          <span className="review-form__hint" aria-live="polite">
            {hoverHint ?? (rating ? RATING_HINTS[rating] : 'Select 1–5 stars')}
          </span>
        </div>
        <div className="review-form__quick" role="group" aria-label="Rating shortcuts">
          {[5, 4, 3, 2, 1].map((n) => (
            <button
              key={n}
              type="button"
              className={cn('chip', { 'chip--active': rating === n })}
              onMouseEnter={() => setHoverHint(RATING_HINTS[n])}
              onMouseLeave={() => setHoverHint(null)}
              onClick={() => {
                setRating(n);
                setErrors((prev) => ({ ...prev, rating: undefined }));
              }}
            >
              {n}★ {RATING_HINTS[n]}
            </button>
          ))}
        </div>
        {errors.rating && (
          <p className="field__error" role="alert">
            {errors.rating}
          </p>
        )}
      </div>

      <TextArea
        label="Your review"
        hint="What was it like working with them? Responsiveness, negotiation, local knowledge…"
        rows={5}
        maxLength={REVIEW_MAX}
        showCount
        value={comment}
        error={errors.comment}
        onChange={(e) => {
          setComment(e.target.value);
          if (errors.comment) setErrors((prev) => ({ ...prev, comment: undefined }));
        }}
      />

      <div className="cluster cluster--end">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={submitting} leftIcon="star">
          Post review
        </Button>
      </div>
    </form>
  );
}
