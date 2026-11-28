import { PrismaClient } from '@prisma/client';
import { env } from '../config';

const globalForPrisma = globalThis as unknown as { __estatehubPrisma?: PrismaClient };

function createClient(): PrismaClient {
  return new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });
}

/** Single PrismaClient per process (survives tsx watch reloads in development). */
export const prisma: PrismaClient = globalForPrisma.__estatehubPrisma ?? createClient();

if (env.NODE_ENV !== 'production') {
  globalForPrisma.__estatehubPrisma = prisma;
}

export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}
