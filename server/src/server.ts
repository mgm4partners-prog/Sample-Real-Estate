import type { Server } from 'node:http';
import type { Socket } from 'node:net';
import { createApp } from './app';
import { env } from './config';
import { logger } from './lib/logger';
import { disconnectPrisma, prisma } from './lib/prisma';
import { purgeExpiredTokens } from './modules/auth/auth.service';
import { ensureUploadDirs } from './modules/uploads/uploads.service';

const SHUTDOWN_TIMEOUT_MS = 10_000;
const TOKEN_PURGE_INTERVAL_MS = 6 * 60 * 60 * 1000;

async function main(): Promise<void> {
  ensureUploadDirs();
  await prisma.$connect();

  const app = createApp();
  const server: Server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, `EstateHub API listening on http://localhost:${env.PORT}/api/v1`);
  });
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  const sockets = new Set<Socket>();
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });

  const purgeTimer = setInterval(() => {
    purgeExpiredTokens()
      .then((counts) => logger.debug(counts, 'purged expired tokens'))
      .catch((err) => logger.warn({ err }, 'token purge failed'));
  }, TOKEN_PURGE_INTERVAL_MS);
  purgeTimer.unref();

  let shuttingDown = false;
  const shutdown = async (signal: string, exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'shutting down');
    clearInterval(purgeTimer);

    const force = setTimeout(() => {
      logger.error('forced shutdown after timeout');
      for (const socket of sockets) socket.destroy();
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    force.unref();

    server.close(async (err) => {
      if (err) logger.error({ err }, 'error closing HTTP server');
      try {
        await disconnectPrisma();
      } catch (dbErr) {
        logger.error({ err: dbErr }, 'error disconnecting database');
      }
      logger.info('shutdown complete');
      process.exit(err ? 1 : exitCode);
    });
    // Let idle keep-alive connections close immediately.
    for (const socket of sockets) {
      if (!(socket as Socket & { _httpMessage?: unknown })._httpMessage) socket.destroy();
    }
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    logger.error({ err: reason }, 'unhandled promise rejection');
  });
  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'uncaught exception');
    void shutdown('uncaughtException', 1);
  });
}

main().catch((err) => {
  logger.fatal({ err }, 'failed to start server');
  process.exit(1);
});
