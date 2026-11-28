// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Validator<V = any> = (value: unknown, values: V) => string | undefined;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[\d\s().-]{7,20}$/;
const ZIP_RE = /^\d{5}(-\d{4})?$/;

const isBlank = (v: unknown) =>
  v == null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);

export const isEmail = (v: string): boolean => EMAIL_RE.test(v.trim());
export const isPhone = (v: string): boolean => PHONE_RE.test(v.trim()) && v.replace(/\D/g, '').length >= 7;
export const isZip = (v: string): boolean => ZIP_RE.test(v.trim());
export function isUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Too short' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  checks: { length: boolean; lowercase: boolean; uppercase: boolean; number: boolean; symbol: boolean };
}

const STRENGTH_LABELS: PasswordStrength['label'][] = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'];

export function passwordStrength(password: string): PasswordStrength {
  const checks = {
    length: password.length >= 8,
    lowercase: /[a-z]/.test(password),
    uppercase: /[A-Z]/.test(password),
    number: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
  };
  if (!checks.length) return { score: 0, label: 'Too short', checks };
  const variety = [checks.lowercase, checks.uppercase, checks.number, checks.symbol].filter(Boolean).length;
  const score = Math.min(4, Math.max(1, variety - 1) + (password.length >= 12 ? 1 : 0)) as PasswordStrength['score'];
  return { score, label: STRENGTH_LABELS[score], checks };
}

export const validators = {
  required:
    (message = 'This field is required'): Validator =>
    (value) =>
      isBlank(value) || value === false ? message : undefined,
  minLength:
    (n: number, message?: string): Validator =>
    (value) =>
      typeof value === 'string' && value.length > 0 && value.trim().length < n
        ? message ?? `Must be at least ${n} characters`
        : undefined,
  maxLength:
    (n: number, message?: string): Validator =>
    (value) =>
      typeof value === 'string' && value.length > n ? message ?? `Must be ${n} characters or fewer` : undefined,
  email:
    (message = 'Enter a valid email address'): Validator =>
    (value) =>
      typeof value === 'string' && value.trim() !== '' && !isEmail(value) ? message : undefined,
  phone:
    (message = 'Enter a valid phone number'): Validator =>
    (value) =>
      typeof value === 'string' && value.trim() !== '' && !isPhone(value) ? message : undefined,
  min:
    (n: number, message?: string): Validator =>
    (value) => {
      if (isBlank(value)) return undefined;
      const num = Number(value);
      return Number.isFinite(num) && num < n ? message ?? `Must be at least ${n}` : undefined;
    },
  max:
    (n: number, message?: string): Validator =>
    (value) => {
      if (isBlank(value)) return undefined;
      const num = Number(value);
      return Number.isFinite(num) && num > n ? message ?? `Must be at most ${n}` : undefined;
    },
  matches:
    (field: string, label = field): Validator =>
    (value, values) =>
      value !== (values as Record<string, unknown>)[field] ? `Must match ${label}` : undefined,
  password:
    (message = 'Use at least 8 characters with letters and numbers'): Validator =>
    (value) => {
      if (typeof value !== 'string' || value === '') return undefined;
      const s = passwordStrength(value);
      return s.checks.length && (s.checks.lowercase || s.checks.uppercase) && s.checks.number ? undefined : message;
    },
};

/** Runs each field's validators in order; returns the first error per failing field. */
export function validate<V extends object>(
  values: V,
  schema: Partial<Record<keyof V, Array<Validator<V>>>>,
): Partial<Record<keyof V, string>> {
  const errors: Partial<Record<keyof V, string>> = {};
  for (const key of Object.keys(schema) as Array<keyof V>) {
    for (const rule of schema[key] ?? []) {
      const message = rule(values[key], values);
      if (message) {
        errors[key] = message;
        break;
      }
    }
  }
  return errors;
}

export const hasErrors = (errors: object): boolean =>
  Object.values(errors).some((v) => v != null && v !== '');
