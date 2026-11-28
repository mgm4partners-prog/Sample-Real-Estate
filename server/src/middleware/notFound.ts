import type { RequestHandler } from 'express';
import { HttpError } from '../lib/httpError';

export const notFound: RequestHandler = (req, _res, next) => {
  next(HttpError.notFound(`Route ${req.method} ${req.originalUrl.split('?')[0]} not found`));
};
