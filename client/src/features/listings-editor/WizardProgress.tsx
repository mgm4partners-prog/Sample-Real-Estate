import { Icon } from '@/components/ui';
import { cn } from '@/utils/classNames';
import type { EditorStep, EditorStepId } from './validation';

export interface WizardProgressProps {
  steps: EditorStep[];
  current: EditorStepId;
  /** Steps that currently have validation errors. */
  invalid: Set<EditorStepId>;
  /** Steps the user has already visited (clickable). */
  visited: Set<EditorStepId>;
  onSelect: (id: EditorStepId) => void;
}

/** Numbered step indicator; visited steps are buttons so users can jump back and forth. */
export function WizardProgress({ steps, current, invalid, visited, onSelect }: WizardProgressProps) {
  const currentIndex = steps.findIndex((s) => s.id === current);
  return (
    <nav className="listing-editor__progress" aria-label="Listing editor steps">
      <ol className="wizard-steps">
        {steps.map((step, i) => {
          const isCurrent = step.id === current;
          const isDone = i < currentIndex && !invalid.has(step.id);
          const hasError = invalid.has(step.id) && visited.has(step.id) && !isCurrent;
          const clickable = visited.has(step.id) || i <= currentIndex;
          return (
            <li
              key={step.id}
              className={cn(
                'wizard-steps__item',
                isCurrent && 'wizard-steps__item--current',
                isDone && 'wizard-steps__item--done',
                hasError && 'wizard-steps__item--error',
              )}
            >
              <button
                type="button"
                className="wizard-steps__button"
                onClick={() => onSelect(step.id)}
                disabled={!clickable}
                aria-current={isCurrent ? 'step' : undefined}
              >
                <span className="wizard-steps__marker" aria-hidden="true">
                  {hasError ? <Icon name="alert" size={14} /> : isDone ? <Icon name="check" size={14} /> : i + 1}
                </span>
                <span className="wizard-steps__text">
                  <span className="wizard-steps__label">{step.label}</span>
                  <span className="wizard-steps__desc">{step.description}</span>
                </span>
                {hasError && <span className="sr-only">(has errors)</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
