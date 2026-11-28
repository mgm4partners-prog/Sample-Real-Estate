import type { RequestHandler } from 'express';
import { logger } from '../lib/logger';

const SKIP_PATHS = new Set(['/health', '/api/v1/health']);

/** Logs one line per completed request with status, duration and user. */
export const requestLogger: RequestHandler = (req, res, next) => {
  if (SKIP_PATHS.has(req.path)) return next();
  const start = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    const entry = {
      requestId: req.id,
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      durationMs: Math.round(durationMs * 10) / 10,
      userId: req.user?.id,
      ip: req.ip,
      contentLength: res.getHeader('content-length'),
    };
    if (res.statusCode >= 500) logger.error(entry, 'request failed');
    else if (res.statusCode >= 400) logger.warn(entry, 'request rejected');
    else logger.info(entry, 'request completed');
  });

  next();
};
