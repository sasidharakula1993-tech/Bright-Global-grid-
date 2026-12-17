import 'dotenv/config';
import { loadEnv } from './config/env.js';
import { checkDatabaseConnectivity, getPrismaClient } from './config/prisma.js';
import { createApp } from './app.js';

async function bootstrap() {
  const env = loadEnv();
  const prisma = getPrismaClient();

  const dbCheck = await checkDatabaseConnectivity(prisma);
  if (!dbCheck.connected) {
    throw new Error(`Unable to connect to PostgreSQL: ${dbCheck.error}`);
  }

  const app = createApp({ env, prisma });
  const server = app.listen(env.PORT, () => {
    console.log(`[Bright Grid Global Backend] Listening on port ${env.PORT} (${env.NODE_ENV}) | PostgreSQL connected (${dbCheck.latencyMs}ms)`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[Bright Grid Global Backend] Startup failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
