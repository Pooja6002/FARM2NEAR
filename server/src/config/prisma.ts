import { PrismaClient } from '@prisma/client';
import { env } from './env.js';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

let clientInstance: PrismaClient | undefined = globalForPrisma.prisma;

/**
 * Lazy singleton PrismaClient accessor so liveness checks and unit tests
 * can import the Express app without requiring an active DATABASE_URL.
 */
export function getPrisma(): PrismaClient {
  if (!clientInstance) {
    clientInstance = new PrismaClient({
      log: env.isDev ? ['warn', 'error'] : ['error'],
    });
    if (!env.isProd) {
      globalForPrisma.prisma = clientInstance;
    }
  }
  return clientInstance;
}

export async function disconnectPrisma(): Promise<void> {
  if (clientInstance) {
    await clientInstance.$disconnect();
    clientInstance = undefined;
    globalForPrisma.prisma = undefined;
  }
}
