import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import type { ApiError } from '@estatehub/shared';
import { HttpError } from '../lib/httpError';
import { logger } from '../lib/logger';
import { formatZodIssues } from './validate';

interface PrismaKnownError {
  name: 'PrismaClientKnownRequestError';
  code: string;
  meta?: Record<string, unknown>;
}

interface MulterLikeError {
  name: 'MulterError';
  code: string;
  field?: string;
  message: string;
}

// Duck-typed so this module does not depend on a generated Prisma client or on multer at load time.
const isPrismaKnownError = (err: unknown): err is PrismaKnownError =>
  typeof err === 'object' && err !== null && (err as Error).name === 'PrismaClientKnownRequestError' &&
  typeof (err as PrismaKnownError).code === 'string';

const isPrismaValidationError = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && (err as Error).name === 'PrismaClientValidationError';

const isMulterError = (err: unknown): err is MulterLikeError =>
  typeof err === 'object' && err !== null && (err as Error).name === 'MulterError';

function fromPrisma(err: PrismaKnownError): HttpError {
  switch (err.code) {
    case 'P2002': {
      const target = (err.meta?.target as string[] | string | undefined) ?? [];
      const fields = Array.isArray(target) ? target : [target];
      return HttpError.conflict(
        fields.length ? `A record with this ${fields.join(', ')} already exists` : 'Duplicate record',
        { fields },
      );
    }
    case 'P2025':
      return HttpError.notFound((err.meta?.cause as string | undefined) ?? 'Record not found');
    case 'P2003':
      return HttpError.badRequest('Related record does not exist', { field: err.meta?.field_name });
    case 'P2000':
      return HttpError.badRequest('Value too long for field', { field: err.meta?.column_name });
    default:
      return HttpError.internal();
  }
}

function fromMulter(err: MulterLikeError): HttpError {
  if (err.code === 'LIMIT_FILE_SIZE') return new HttpError(413, 'PAYLOAD_TOO_LARGE', 'File is too large');
  if (err.code === 'LIMIT_UNEXPECTED_FILE') return HttpError.badRequest(`Unexpected file field "${err.field ?? ''}"`);
  return HttpError.badRequest(err.message);
}

/** Normalizes any thrown value into an `HttpError`. */
export function toHttpError(err: unknown): HttpError {
  if (err instanceof HttpError) return err;
  if (err instanceof ZodError) return HttpError.validation(formatZodIssues(err.issues));
  if (isPrismaKnownError(err)) return fromPrisma(err);
  if (isPrismaValidationError(err)) return HttpError.badRequest('Invalid query parameters');
  if (isMulterError(err)) return fromMulter(err);
  if (typeof err === 'object' && err !== null) {
    const e = err as { type?: string; status?: number; statusCode?: number; message?: string };
    // body-parser errors
    if (e.type === 'entity.parse.failed') return HttpError.badRequest('Malformed JSON body');
    if (e.type === 'entity.too.large') return new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Request body too large');
    const status = e.status ?? e.statusCode;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return new HttpError(status, 'BAD_REQUEST', e.message ?? 'Bad request');
    }
  }
  return HttpError.internal();
}

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const httpError = toHttpError(err);
  const log = { err, requestId: req.id, method: req.method, url: req.originalUrl, status: httpError.status };
  if (httpError.status >= 500) logger.error(log, 'Unhandled error');
  else logger.debug(log, httpError.message);

  const body: ApiError = httpError.toJSON();
  if (httpError.status === 429 || httpError.status === 401) res.setHeader('Cache-Control', 'no-store');
  res.status(httpError.status).json(body);
};
