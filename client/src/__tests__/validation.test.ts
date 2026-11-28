import { describe, expect, it } from 'vitest';
import {
  hasErrors,
  isEmail,
  isPhone,
  isUrl,
  isZip,
  passwordStrength,
  validate,
  validators,
  type Validator,
} from '@/utils/validation';

describe('format checks', () => {
  it('isEmail', () => {
    expect(isEmail('jane@example.com')).toBe(true);
    expect(isEmail('  jane.doe+homes@mail.example.co  ')).toBe(true);
    expect(isEmail('jane@example')).toBe(false);
    expect(isEmail('jane example.com')).toBe(false);
    expect(isEmail('@example.com')).toBe(false);
    expect(isEmail('')).toBe(false);
  });

  it('isPhone', () => {
    expect(isPhone('(555) 123-4567')).toBe(true);
    expect(isPhone('+1 555 123 4567')).toBe(true);
    expect(isPhone('555.123.4567')).toBe(true);
    expect(isPhone('123')).toBe(false);
    expect(isPhone('call me maybe')).toBe(false);
    expect(isPhone('-- -- -- --')).toBe(false);
  });

  it('isZip', () => {
    expect(isZip('62701')).toBe(true);
    expect(isZip('62701-1234')).toBe(true);
    expect(isZip('6270')).toBe(false);
    expect(isZip('62701-12')).toBe(false);
    expect(isZip('ABCDE')).toBe(false);
  });

  it('isUrl only accepts http(s)', () => {
    expect(isUrl('https://example.com/listing/1')).toBe(true);
    expect(isUrl('http://localhost:5173')).toBe(true);
    expect(isUrl('ftp://example.com')).toBe(false);
    expect(isUrl('javascript:alert(1)')).toBe(false);
    expect(isUrl('example.com')).toBe(false);
  });
});

describe('passwordStrength', () => {
  it('rejects short passwords', () => {
    const s = passwordStrength('Ab1!');
    expect(s.score).toBe(0);
    expect(s.label).toBe('Too short');
    expect(s.checks.length).toBe(false);
  });

  it('scores by character variety and length', () => {
    expect(passwordStrength('abcdefgh').score).toBe(1);
    expect(passwordStrength('abcdefg1').label).toBe('Weak');
    expect(passwordStrength('Abcdefg1').score).toBe(2);
    expect(passwordStrength('Abcdefg1!').score).toBe(3);
    expect(passwordStrength('Abcdefg1!xyz').score).toBe(4);
    expect(passwordStrength('Abcdefg1!xyz').label).toBe('Strong');
  });

  it('reports individual checks', () => {
    expect(passwordStrength('Password1').checks).toEqual({
      length: true,
      lowercase: true,
      uppercase: true,
      number: true,
      symbol: false,
    });
  });
});

describe('validators', () => {
  const run = (v: Validator, value: unknown, values: object = {}) => v(value, values);

  it('required treats blank strings, empty arrays, null and false as missing', () => {
    const required = validators.required();
    expect(run(required, '')).toBe('This field is required');
    expect(run(required, '   ')).toBeDefined();
    expect(run(required, [])).toBeDefined();
    expect(run(required, null)).toBeDefined();
    expect(run(required, false)).toBeDefined();
    expect(run(required, 'x')).toBeUndefined();
    expect(run(required, 0)).toBeUndefined();
    expect(run(validators.required('Name please'), '')).toBe('Name please');
  });

  it('minLength / maxLength ignore empty values', () => {
    expect(run(validators.minLength(3), 'ab')).toBe('Must be at least 3 characters');
    expect(run(validators.minLength(3), '')).toBeUndefined();
    expect(run(validators.minLength(3), 'abc')).toBeUndefined();
    expect(run(validators.maxLength(3), 'abcd')).toBe('Must be 3 characters or fewer');
    expect(run(validators.maxLength(3), 'abc')).toBeUndefined();
  });

  it('email / phone only validate non-empty values', () => {
    expect(run(validators.email(), '')).toBeUndefined();
    expect(run(validators.email(), 'nope')).toBe('Enter a valid email address');
    expect(run(validators.email(), 'a@b.co')).toBeUndefined();
    expect(run(validators.phone(), '')).toBeUndefined();
    expect(run(validators.phone(), '12')).toBe('Enter a valid phone number');
  });

  it('min / max compare numerically and skip blanks', () => {
    expect(run(validators.min(5), '3')).toBe('Must be at least 5');
    expect(run(validators.min(5), 5)).toBeUndefined();
    expect(run(validators.min(5), '')).toBeUndefined();
    expect(run(validators.max(10), 11)).toBe('Must be at most 10');
    expect(run(validators.max(10), '10')).toBeUndefined();
  });

  it('matches compares against another field', () => {
    const v = validators.matches('password', 'password');
    expect(run(v, 'abc', { password: 'abd' })).toBe('Must match password');
    expect(run(v, 'abc', { password: 'abc' })).toBeUndefined();
  });

  it('password requires length, letters and a number', () => {
    expect(run(validators.password(), 'abcdefgh')).toBeDefined();
    expect(run(validators.password(), 'abc1')).toBeDefined();
    expect(run(validators.password(), 'abcdefg1')).toBeUndefined();
    expect(run(validators.password(), '')).toBeUndefined();
  });
});

describe('validate', () => {
  interface Values {
    name: string;
    email: string;
    age: string;
  }

  const schema = {
    name: [validators.required(), validators.minLength(2)],
    email: [validators.required(), validators.email()],
    age: [validators.min(18)],
  };

  it('returns only failing fields with the first error each', () => {
    const errors = validate<Values>({ name: '', email: 'bad', age: '30' }, schema);
    expect(errors).toEqual({ name: 'This field is required', email: 'Enter a valid email address' });
    expect(hasErrors(errors)).toBe(true);
  });

  it('returns an empty object for valid values', () => {
    const errors = validate<Values>({ name: 'Jane', email: 'jane@example.com', age: '' }, schema);
    expect(errors).toEqual({});
    expect(hasErrors(errors)).toBe(false);
  });

  it('passes the whole values object to each validator', () => {
    const errors = validate(
      { password: 'abcdefg1', confirm: 'abcdefg2' },
      { confirm: [validators.matches('password', 'password')] },
    );
    expect(errors).toEqual({ confirm: 'Must match password' });
  });
});
