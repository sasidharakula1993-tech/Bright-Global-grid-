import { PrismaClient } from '@prisma/client';

let singletonClient: PrismaClient | null = null;

export function getPrismaClient(): PrismaClient {
  if (!singletonClient) {
    singletonClient = new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }
  return singletonClient;
}

export interface DbCheckResult {
  connected: boolean;
  latencyMs: number;
  error?: string;
}

export interface DatabaseProbeClient {
  $queryRaw: (query: TemplateStringsArray, ...values: unknown[]) => Promise<unknown>;
}

export async function checkDatabaseConnectivity(client: DatabaseProbeClient): Promise<DbCheckResult> {
  const start = Date.now();
  try {
    await client.$queryRaw`SELECT 1`;
    return {
      connected: true,
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    return {
      connected: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : 'Database connection check failed',
    };
  }
}
