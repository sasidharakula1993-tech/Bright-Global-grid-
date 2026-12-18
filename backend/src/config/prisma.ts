import { PrismaClient } from '@prisma/client';
import { sanitizeLogText } from '../middleware/requestLogger.js';

declare global {
  // eslint-disable-next-line no-var
  var __bggPrismaClient: PrismaClient | undefined;
}

const TRANSIENT_PRISMA_CODES = new Set([
  'P1001', // Can't reach database server
  'P1002', // Database server timed out
  'P1008', // Operations timed out
  'P1017', // Server has closed the connection
  'P2024', // Timed out fetching a new connection from the connection pool
  'P2028', // Transaction API error / timeout
]);

export function isTransientDatabaseError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const candidate = err as { code?: unknown; name?: unknown; message?: unknown };
  const code = typeof candidate.code === 'string' ? candidate.code : '';
  const name = typeof candidate.name === 'string' ? candidate.name : '';
  const message = typeof candidate.message === 'string' ? candidate.message.toLowerCase() : '';

  if (TRANSIENT_PRISMA_CODES.has(code)) return true;
  if (name === 'PrismaClientInitializationError' || name === 'PrismaClientRustPanicError') {
    return true;
  }
  return (
    message.includes('timed out fetching a new connection') ||
    message.includes('unable to start a transaction') ||
    message.includes("can't reach database server") ||
    message.includes('server has closed the connection') ||
    message.includes('econnreset') ||
    message.includes('etimedout')
  );
}

/**
 * Ensures Supabase PgBouncer transaction pooler URIs (port 6543) carry safe pool parameters
 * without ever mutating credentials or failing on local/test URLs.
 */
export function buildRuntimeDatabaseUrl(rawUrl: string | undefined): string | undefined {
  if (!rawUrl || !rawUrl.includes(':6543')) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.searchParams.has('pgbouncer')) parsed.searchParams.set('pgbouncer', 'true');
    if (!parsed.searchParams.has('connection_limit')) parsed.searchParams.set('connection_limit', '10');
    if (!parsed.searchParams.has('pool_timeout')) parsed.searchParams.set('pool_timeout', '20');
    if (!parsed.searchParams.has('connect_timeout')) parsed.searchParams.set('connect_timeout', '15');
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function getPrismaClient(): PrismaClient {
  if (!globalThis.__bggPrismaClient) {
    const runtimeUrl = buildRuntimeDatabaseUrl(process.env.DATABASE_URL);
    globalThis.__bggPrismaClient = new PrismaClient({
      ...(runtimeUrl ? { datasources: { db: { url: runtimeUrl } } } : {}),
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
      transactionOptions: {
        maxWait: 10_000,
        timeout: 15_000,
      },
    });
  }
  return globalThis.__bggPrismaClient;
}

/**
 * Bounded retry helper strictly for IDEMPOTENT database reads / health checks during
 * transient PgBouncer pool or cold-start hiccups. Never use for non-idempotent mutations.
 */
export async function withDbReadRetry<T>(operation: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (!isTransientDatabaseError(err) || attempt >= maxAttempts) {
        throw err;
      }
      const jitterMs = 120 * attempt + Math.floor(Math.random() * 80);
      await new Promise((resolve) => setTimeout(resolve, jitterMs));
    }
  }
  throw lastError;
}

export interface DbCheckResult {
  connected: boolean;
  latencyMs: number;
  error?: string;
}

export interface DatabaseProbeClient {
  $queryRaw: (query: TemplateStringsArray, ...values: unknown[]) => Promise<unknown>;
}

export async function checkDatabaseConnectivity(
  client: DatabaseProbeClient,
  timeoutMs = 4500,
): Promise<DbCheckResult> {
  const start = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      client.$queryRaw`SELECT 1`,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Database health check timed out')), timeoutMs);
      }),
    ]);
    return {
      connected: true,
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    return {
      connected: false,
      latencyMs: Date.now() - start,
      error: sanitizeLogText(err),
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
