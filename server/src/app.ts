import cors, { type CorsOptions } from 'cors';
import express, { type Express, type Router } from 'express';
import helmet from 'helmet';
import { API_PREFIX } from '@estatehub/shared';
import { env, isProduction, uploadDir } from './config';
import { prisma } from './lib/prisma';
import { errorHandler } from './middleware/errorHandler';
import { notFound } from './middleware/notFound';
import { apiLimiter } from './middleware/rateLimiters';
import { requestId } from './middleware/requestId';
import { requestLogger } from './middleware/requestLogger';
import { buildApiRouter } from './routes';

export interface AppOptions {
  /** Override the API router (e.g. to mount a subset of modules in tests). Defaults to routes.ts. */
  apiRouter?: Router;
}

function corsOptions(): CorsOptions {
  const allowed = new Set(env.CORS_ORIGINS);
  return {
    origin(origin, cb) {
      // Non-browser clients (curl, server-to-server) send no Origin header.
      if (!origin || allowed.has('*') || allowed.has(origin)) return cb(null, true);
      return cb(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'RateLimit', 'RateLimit-Policy', 'Retry-After'],
    maxAge: 600,
  };
}

export function createApp(options: AppOptions = {}): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY ? 1 : false);
  app.set('etag', 'strong');

  app.use(requestId);
  app.use(
    helmet({
      // Images in /uploads are embedded by the SPA on a different origin.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: isProduction ? undefined : false,
    }),
  );
  app.use(cors(corsOptions()));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(requestLogger);

  app.use(
    '/uploads',
    express.static(uploadDir, {
      fallthrough: true,
      index: false,
      dotfiles: 'deny',
      maxAge: isProduction ? '30d' : 0,
      immutable: isProduction,
      setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
    }),
  );

  const health = async (_req: express.Request, res: express.Response) => {
    let database: 'up' | 'down' = 'up';
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      database = 'down';
    }
    res.status(database === 'up' ? 200 : 503).json({
      status: database === 'up' ? 'ok' : 'degraded',
      database,
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  };
  app.get('/health', health);
  app.get(`${API_PREFIX}/health`, health);

  app.use(API_PREFIX, apiLimiter, options.apiRouter ?? buildApiRouter());

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
