import crypto from 'node:crypto';
import type { RequestHandler } from 'express';

const HEADER = 'x-request-id';
const VALID_ID = /^[A-Za-z0-9._-]{8,128}$/;

/** Propagates an incoming `X-Request-Id` (when well-formed) or generates one; echoes it on the response. */
export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.headers[HEADER];
  const candidate = Array.isArray(incoming) ? incoming[0] : incoming;
  req.id = candidate && VALID_ID.test(candidate) ? candidate : crypto.randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
};
