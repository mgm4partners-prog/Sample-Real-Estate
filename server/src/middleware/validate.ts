import type { RequestHandler } from 'express';
import { ZodError, type ZodIssue, type ZodTypeAny } from 'zod';
import { HttpError } from '../lib/httpError';

export interface ValidationSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

export interface ValidationIssue {
  path: string;
  message: string;
}

type Source = keyof ValidationSchemas;
const SOURCES: Source[] = ['params', 'query', 'body'];

export function formatZodIssues(issues: ZodIssue[], prefix?: string): ValidationIssue[] {
  return issues.map((issue) => ({
    path: [prefix, ...issue.path].filter((p) => p !== undefined && p !== '').join('.'),
    message: issue.message,
  }));
}

/**
 * Validates `req.params`, `req.query` and `req.body` against Zod schemas.
 * Parsed output (with coercions, defaults and stripped unknown keys) replaces the original values.
 * All failing sources are reported together as a single 400 VALIDATION_ERROR.
 */
export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req, _res, next) => {
    const problems: ValidationIssue[] = [];
    for (const source of SOURCES) {
      const schema = schemas[source];
      if (!schema) continue;
      const input = source === 'body' ? (req.body ?? {}) : req[source];
      const result = schema.safeParse(input);
      if (!result.success) {
        problems.push(...formatZodIssues(result.error.issues, source));
        continue;
      }
      if (source === 'query') {
        // Express 4 exposes `query` as a plain property; redefine to be safe with getter-based variants.
        Object.defineProperty(req, 'query', { value: result.data, writable: true, configurable: true, enumerable: true });
      } else {
        (req as unknown as Record<Source, unknown>)[source] = result.data;
      }
    }
    if (problems.length > 0) return next(HttpError.validation(problems));
    return next();
  };
}

export function isZodError(err: unknown): err is ZodError {
  return err instanceof ZodError;
}
