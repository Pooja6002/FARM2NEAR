import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { disconnectPrisma } from './config/prisma.js';
import { initSocketServer } from './realtime/socket.js';

const app = createApp();
const server = http.createServer(app);
initSocketServer(server);

server.listen(env.PORT, () => {
  logger.info(
    {
      port: env.PORT,
      env: env.NODE_ENV,
      allowedOrigins: env.allowedOrigins,
      capabilities: env.capabilities,
      realtime: 'socket.io enabled',
    },
    `FARM2NEAR API listening on http://localhost:${env.PORT}`,
  );
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Graceful shutdown initiated');
  server.close(async () => {
    await disconnectPrisma();
    logger.info('HTTP server and database connections closed');
    process.exit(0);
  });

  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
