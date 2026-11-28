import {
  forwardRef,
  useCallback,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/utils/classNames';
import { Icon, type IconName } from './Icon';

/* -------------------------------------------------------------------------- */
/* Field wrapper                                                              */
/* -------------------------------------------------------------------------- */

interface FieldProps {
  id: string;
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  className?: string;
  /** Extra content rendered on the label row (e.g. "Forgot password?" link or a counter). */
  labelAside?: ReactNode;
  children: ReactNode;
}

export function Field({ id, label, hint, error, required, className, labelAside, children }: FieldProps) {
  return (
    <div className={cn('field', { 'field--error': Boolean(error) }, className)}>
      {(label || labelAside) && (
        <div className="field__label-row">
          {label && (
            <label className="field__label" htmlFor={id}>
              {label}
              {required && (
                <span className="field__required" aria-hidden="true">
                  {' '}
                  *
                </span>
              )}
            </label>
          )}
          {labelAside && <span className="field__aside">{labelAside}</span>}
        </div>
      )}
      {children}
      {error ? (
        <p className="field__error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(id: string, error: unknown, hint: unknown, extra?: string): string | undefined {
  const ids = [error ? `${id}-error` : hint ? `${id}-hint` : null, extra].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
}

/* -------------------------------------------------------------------------- */
/* Input                                                                      */
/* -------------------------------------------------------------------------- */

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  leftIcon?: IconName;
  rightElement?: ReactNode;
  labelAside?: ReactNode;
  /** Class for the outer .field wrapper (className goes to the <input>). */
  wrapperClassName?: string;
  inputSize?: 'sm' | 'md' | 'lg';
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    hint,
    error,
    leftIcon,
    rightElement,
    labelAside,
    wrapperClassName,
    inputSize = 'md',
    id,
    className,
    required,
    'aria-describedby': ariaDescribedBy,
    ...rest
  },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? `input-${autoId}`;
  return (
    <Field id={inputId} label={label} hint={hint} error={error} required={required} labelAside={labelAside} className={wrapperClassName}>
      <div
        className={cn('input-wrap', {
          'input-wrap--left': Boolean(leftIcon),
          'input-wrap--right': Boolean(rightElement),
        })}
      >
        {leftIcon && (
          <span className="input-wrap__icon" aria-hidden="true">
            <Icon name={leftIcon} size={18} />
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cn('input', inputSize !== 'md' && `input--${inputSize}`, { 'input--error': Boolean(error) }, className)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(inputId, error, hint, ariaDescribedBy)}
          required={required}
          {...rest}
        />
        {rightElement && <span className="input-wrap__right">{rightElement}</span>}
      </div>
    </Field>
  );
});

/** Password input with a show/hide toggle. */
export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputProps, 'type' | 'rightElement'>>(function PasswordInput(
  props,
  ref,
) {
  const [visible, setVisible] = useState(false);
  return (
    <Input
      ref={ref}
      type={visible ? 'text' : 'password'}
      autoComplete="current-password"
      {...props}
      rightElement={
        <button
          type="button"
          className="input-toggle"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
        >
          <Icon name="eye" size={18} />
        </button>
      }
    />
  );
});

/* -------------------------------------------------------------------------- */
/* TextArea                                                                   */
/* -------------------------------------------------------------------------- */

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** Shows "n / maxLength" (requires maxLength). */
  showCount?: boolean;
  wrapperClassName?: string;
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { label, hint, error, showCount, wrapperClassName, id, className, maxLength, value, defaultValue, onChange, required, rows = 4, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? `textarea-${autoId}`;
  const controlled = value !== undefined;
  const [innerLength, setInnerLength] = useState(String(defaultValue ?? '').length);
  const length = controlled ? String(value ?? '').length : innerLength;
  const counter =
    showCount && maxLength ? (
      <span className={cn('field__count', { 'field__count--limit': length >= maxLength })} aria-live="polite">
        {length} / {maxLength}
      </span>
    ) : undefined;

  return (
    <Field id={inputId} label={label} hint={hint} error={error} required={required} labelAside={counter} className={wrapperClassName}>
      <textarea
        ref={ref}
        id={inputId}
        rows={rows}
        className={cn('textarea', { 'input--error': Boolean(error) }, className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(inputId, error, hint)}
        maxLength={maxLength}
        value={value}
        defaultValue={defaultValue}
        required={required}
        onChange={(e) => {
          if (!controlled) setInnerLength(e.target.value.length);
          onChange?.(e);
        }}
        {...rest}
      />
    </Field>
  );
});

/* -------------------------------------------------------------------------- */
/* Select                                                                     */
/* -------------------------------------------------------------------------- */

export interface SelectOption<V extends string = string> {
  value: V;
  label: ReactNode;
  disabled?: boolean;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  options: ReadonlyArray<SelectOption>;
  /** Adds an empty first option with this text. */
  placeholder?: string;
  wrapperClassName?: string;
  selectSize?: 'sm' | 'md';
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, options, placeholder, wrapperClassName, selectSize = 'md', id, className, required, ...rest },
  ref,
) {
  const autoId = useId();
  const selectId = id ?? `select-${autoId}`;
  return (
    <Field id={selectId} label={label} hint={hint} error={error} required={required} className={wrapperClassName}>
      <div className="select-wrap">
        <select
          ref={ref}
          id={selectId}
          className={cn('select', selectSize === 'sm' && 'select--sm', { 'input--error': Boolean(error) }, className)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(selectId, error, hint)}
          required={required}
          {...rest}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {typeof o.label === 'string' || typeof o.label === 'number' ? o.label : String(o.value)}
            </option>
          ))}
        </select>
        <span className="select-wrap__chevron" aria-hidden="true">
          <Icon name="chevron-down" size={16} />
        </span>
      </div>
    </Field>
  );
});

/* -------------------------------------------------------------------------- */
/* Checkbox                                                                   */
/* -------------------------------------------------------------------------- */

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: ReactNode;
  description?: ReactNode;
  error?: ReactNode;
  /** Render as a toggle switch. */
  switch?: boolean;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, error, switch: asSwitch, id, className, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? `checkbox-${autoId}`;
  return (
    <div className={cn('checkbox', { 'checkbox--switch': asSwitch, 'checkbox--disabled': rest.disabled }, className)}>
      <input
        ref={ref}
        id={inputId}
        type="checkbox"
        role={asSwitch ? 'switch' : undefined}
        className="checkbox__input"
        aria-invalid={error ? true : undefined}
        aria-describedby={description ? `${inputId}-desc` : undefined}
        {...rest}
      />
      {(label || description) && (
        <label htmlFor={inputId} className="checkbox__text">
          {label && <span className="checkbox__label">{label}</span>}
          {description && (
            <span className="checkbox__description" id={`${inputId}-desc`}>
              {description}
            </span>
          )}
        </label>
      )}
      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* RadioGroup                                                                 */
/* -------------------------------------------------------------------------- */

export interface RadioOption<V extends string = string> {
  value: V;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}

export interface RadioGroupProps<V extends string = string> {
  name: string;
  label?: ReactNode;
  options: ReadonlyArray<RadioOption<V>>;
  value: V | undefined | null;
  onChange: (value: V) => void;
  direction?: 'row' | 'column';
  /** Render options as bordered cards / segmented buttons. */
  variant?: 'default' | 'cards' | 'segmented';
  error?: ReactNode;
  hint?: ReactNode;
  className?: string;
  disabled?: boolean;
}

export function RadioGroup<V extends string = string>({
  name,
  label,
  options,
  value,
  onChange,
  direction = 'column',
  variant = 'default',
  error,
  hint,
  className,
  disabled,
}: RadioGroupProps<V>) {
  const autoId = useId();
  const groupId = `radio-${autoId}`;
  return (
    <fieldset
      className={cn('radio-group', `radio-group--${direction}`, `radio-group--${variant}`, className)}
      aria-describedby={error ? `${groupId}-error` : hint ? `${groupId}-hint` : undefined}
      disabled={disabled}
    >
      {label && <legend className="field__label">{label}</legend>}
      <div className="radio-group__options">
        {options.map((o) => {
          const optId = `${groupId}-${o.value}`;
          const checked = value === o.value;
          return (
            <label
              key={o.value}
              htmlFor={optId}
              className={cn('radio', { 'radio--checked': checked, 'radio--disabled': o.disabled })}
            >
              <input
                id={optId}
                type="radio"
                name={name}
                value={o.value}
                checked={checked}
                disabled={o.disabled}
                onChange={() => onChange(o.value)}
                className="radio__input"
              />
              <span className="radio__text">
                <span className="radio__label">{o.label}</span>
                {o.description && <span className="radio__description">{o.description}</span>}
              </span>
            </label>
          );
        })}
      </div>
      {error ? (
        <p className="field__error" id={`${groupId}-error`} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="field__hint" id={`${groupId}-hint`}>
          {hint}
        </p>
      ) : null}
    </fieldset>
  );
}

/* -------------------------------------------------------------------------- */
/* RangeSlider                                                                */
/* -------------------------------------------------------------------------- */

export interface RangeSliderProps {
  min: number;
  max: number;
  step?: number;
  value: [number, number];
  onChange: (value: [number, number]) => void;
  /** Fires once when the user releases a thumb (pointer up / key up). */
  onChangeEnd?: (value: [number, number]) => void;
  label?: ReactNode;
  formatValue?: (value: number) => string;
  /** Hide the "lo – hi" readout. */
  hideValues?: boolean;
  disabled?: boolean;
  className?: string;
  minLabel?: string;
  maxLabel?: string;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function RangeSlider({
  min,
  max,
  step = 1,
  value,
  onChange,
  onChangeEnd,
  label,
  formatValue = (v) => String(v),
  hideValues,
  disabled,
  className,
  minLabel = 'Minimum',
  maxLabel = 'Maximum',
}: RangeSliderProps) {
  const autoId = useId();
  const trackRef = useRef<HTMLDivElement>(null);
  const dragging = useRef<0 | 1 | null>(null);
  const latest = useRef(value);
  latest.current = value;

  const span = Math.max(max - min, 1e-9);
  const lo = clamp(Math.min(value[0], value[1]), min, max);
  const hi = clamp(Math.max(value[0], value[1]), min, max);
  const pct = (v: number) => ((v - min) / span) * 100;

  const snap = useCallback(
    (raw: number) => {
      const stepped = Math.round((raw - min) / step) * step + min;
      // Avoid float noise like 0.30000000000000004.
      const decimals = (String(step).split('.')[1] ?? '').length;
      return clamp(Number(stepped.toFixed(decimals)), min, max);
    },
    [min, max, step],
  );

  const update = (index: 0 | 1, raw: number) => {
    const v = snap(raw);
    const [curLo, curHi] = latest.current;
    const next: [number, number] = index === 0 ? [Math.min(v, curHi), curHi] : [curLo, Math.max(v, curLo)];
    if (next[0] !== curLo || next[1] !== curHi) {
      latest.current = next;
      onChange(next);
    }
  };

  const valueFromPointer = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return min;
    return min + clamp((clientX - rect.left) / rect.width, 0, 1) * span;
  };

  const onTrackPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    const v = valueFromPointer(e.clientX);
    const dLo = Math.abs(v - lo);
    const dHi = Math.abs(v - hi);
    // Nearest thumb wins; when both sit on the same value, pick by drag direction.
    const index: 0 | 1 = dLo < dHi ? 0 : dLo > dHi ? 1 : v > hi ? 1 : 0;
    dragging.current = index;
    (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
    update(index, v);
    const thumb = trackRef.current?.querySelectorAll<HTMLElement>('[role="slider"]')[index];
    thumb?.focus();
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragging.current == null) return;
    update(dragging.current, valueFromPointer(e.clientX));
  };

  const endDrag = () => {
    if (dragging.current == null) return;
    dragging.current = null;
    onChangeEnd?.(latest.current);
  };

  const onKeyDown = (index: 0 | 1) => (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const current = latest.current[index];
    const big = Math.max(step, (max - min) / 10);
    let next: number | null = null;
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = current + step;
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        next = current - step;
        break;
      case 'PageUp':
        next = current + big;
        break;
      case 'PageDown':
        next = current - big;
        break;
      case 'Home':
        next = index === 0 ? min : latest.current[0];
        break;
      case 'End':
        next = index === 1 ? max : latest.current[1];
        break;
      default:
        return;
    }
    e.preventDefault();
    update(index, next);
  };

  const thumb = (index: 0 | 1) => {
    const v = index === 0 ? lo : hi;
    return (
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={index === 0 ? minLabel : maxLabel}
        aria-valuemin={index === 0 ? min : lo}
        aria-valuemax={index === 0 ? hi : max}
        aria-valuenow={v}
        aria-valuetext={formatValue(v)}
        aria-disabled={disabled || undefined}
        aria-labelledby={label ? `${autoId}-label` : undefined}
        className={cn('range-slider__thumb', `range-slider__thumb--${index === 0 ? 'lo' : 'hi'}`)}
        style={{ left: `${pct(v)}%` }}
        onKeyDown={onKeyDown(index)}
        onKeyUp={() => onChangeEnd?.(latest.current)}
      />
    );
  };

  return (
    <div className={cn('range-slider', { 'range-slider--disabled': disabled }, className)}>
      {(label || !hideValues) && (
        <div className="range-slider__header">
          {label && (
            <span className="field__label" id={`${autoId}-label`}>
              {label}
            </span>
          )}
          {!hideValues && (
            <span className="range-slider__values" aria-hidden="true">
              {formatValue(lo)} – {formatValue(hi)}
            </span>
          )}
        </div>
      )}
      <div
        ref={trackRef}
        className="range-slider__track"
        onPointerDown={onTrackPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div className="range-slider__fill" style={{ left: `${pct(lo)}%`, width: `${pct(hi) - pct(lo)}%` }} />
        {thumb(0)}
        {thumb(1)}
      </div>
    </div>
  );
}

/** Convenience for native <input> change handlers that only need the value. */
export const valueOf = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => e.target.value;
