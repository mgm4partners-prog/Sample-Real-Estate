import { useCallback, useRef, useState, type ChangeEvent, type FocusEvent, type FormEvent } from 'react';

export type FormErrors<V> = Partial<Record<keyof V, string>>;

export interface UseFormOptions<V> {
  initialValues: V;
  validate?: (values: V) => FormErrors<V>;
  onSubmit: (values: V) => void | Promise<void>;
}

type FieldElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** Minimal controlled-form helper with validation on blur and submit. */
export function useForm<V extends object>({ initialValues, validate, onSubmit }: UseFormOptions<V>) {
  const [values, setValuesState] = useState<V>(initialValues);
  const [errors, setErrors] = useState<FormErrors<V>>({});
  const [touched, setTouched] = useState<Partial<Record<keyof V, boolean>>>({});
  const [submitting, setSubmitting] = useState(false);
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const validateRef = useRef(validate);
  validateRef.current = validate;

  const runValidation = useCallback((v: V) => validateRef.current?.(v) ?? {}, []);

  const setValue = useCallback(<K extends keyof V>(name: K, value: V[K]) => {
    setValuesState((prev) => {
      const next = { ...prev, [name]: value };
      valuesRef.current = next;
      return next;
    });
    // Clear the field's error as soon as the user edits it.
    setErrors((prev) => (prev[name] ? { ...prev, [name]: undefined } : prev));
  }, []);

  const setValues = useCallback((patch: Partial<V>) => {
    setValuesState((prev) => {
      const next = { ...prev, ...patch };
      valuesRef.current = next;
      return next;
    });
  }, []);

  const handleChange = useCallback(
    (e: ChangeEvent<FieldElement>) => {
      const target = e.target;
      const name = target.name as keyof V;
      let value: unknown = target.value;
      if (target instanceof HTMLInputElement) {
        if (target.type === 'checkbox') value = target.checked;
        else if (target.type === 'number' || target.type === 'range') value = target.value === '' ? '' : Number(target.value);
      }
      setValue(name, value as V[keyof V]);
    },
    [setValue],
  );

  const handleBlur = useCallback(
    (e: FocusEvent<FieldElement>) => {
      const name = e.target.name as keyof V;
      setTouched((prev) => ({ ...prev, [name]: true }));
      const fieldError = runValidation(valuesRef.current)[name];
      setErrors((prev) => ({ ...prev, [name]: fieldError }));
    },
    [runValidation],
  );

  const handleSubmit = useCallback(
    async (e?: FormEvent) => {
      e?.preventDefault();
      const current = valuesRef.current;
      const nextErrors = runValidation(current);
      setErrors(nextErrors);
      setTouched(Object.keys(current).reduce((acc, k) => ({ ...acc, [k]: true }), {}));
      if (Object.values(nextErrors).some(Boolean)) return;
      setSubmitting(true);
      try {
        await onSubmit(current);
      } finally {
        setSubmitting(false);
      }
    },
    [onSubmit, runValidation],
  );

  const reset = useCallback(
    (next: V = initialValues) => {
      setValuesState(next);
      valuesRef.current = next;
      setErrors({});
      setTouched({});
    },
    [initialValues],
  );

  const fieldProps = <K extends keyof V>(name: K) => ({
    name: name as string,
    value: (values[name] ?? '') as unknown as string,
    onChange: handleChange,
    onBlur: handleBlur,
    error: touched[name] ? errors[name] : undefined,
  });

  return {
    values,
    errors,
    touched,
    submitting,
    setValue,
    setValues,
    setErrors,
    handleChange,
    handleBlur,
    handleSubmit,
    reset,
    fieldProps,
  };
}
