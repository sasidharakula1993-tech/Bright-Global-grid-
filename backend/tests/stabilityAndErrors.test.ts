import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { loadEnv } from '../src/config/env.js';
import {
  buildRuntimeDatabaseUrl,
  checkDatabaseConnectivity,
  isTransientDatabaseError,
  withDbReadRetry,
} from '../src/config/prisma.js';
import { createApp } from '../src/app.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { requestContextMiddleware, sanitizeLogText } from '../src/middleware/requestLogger.js';
import { isAllowedOrigin } from '../src/utils/dto.js';

const TEST_ENV = loadEnv({
  NODE_ENV: 'test',
  PORT: '5000',
  DATABASE_URL: 'postgresql://user:pass@localhost:6543/postgres?pgbouncer=true',
  DIRECT_URL: 'postgresql://user:pass@localhost:5432/postgres',
  JWT_SECRET: 'test-jwt-secret-key-with-at-least-32-chars',
  CORS_ORIGIN: 'http://localhost:5173',
});

describe('Production Stability, Error Mapping, Pooling & Diagnostics', () => {
  it('normalizes PgBouncer port 6543 URIs safely without mutating credentials or direct URIs', () => {
    const normalized = buildRuntimeDatabaseUrl('postgresql://postgres:secret@aws-1.pooler.supabase.com:6543/postgres');
    expect(normalized).toContain('pgbouncer=true');
    expect(normalized).toContain('connection_limit=10');
    expect(normalized).toContain('pool_timeout=20');
    expect(normalized).toContain('connect_timeout=15');

    const direct = 'postgresql://postgres:secret@db.example.supabase.co:5432/postgres';
    expect(buildRuntimeDatabaseUrl(direct)).toBe(direct);
  });

  it('maps P2024/P2028/PrismaClientInitializationError to HTTP 503 with Retry-After and malformed JSON to 400', async () => {
    const app = express();
    app.use(requestContextMiddleware);
    app.use(express.json());

    app.get('/pool-exhausted', (_req, _res, next) => {
      next(Object.assign(new Error('Timed out fetching a new connection from the connection pool'), { code: 'P2024' }));
    });
    app.get('/tx-timeout', (_req, _res, next) => {
      next(Object.assign(new Error('Unable to start a transaction in the given time.'), { code: 'P2028' }));
    });
    app.post('/vercel-bad-json', (_req, _res, next) => {
      next(Object.assign(new Error('Invalid JSON'), { statusCode: 400 }));
    });
    app.post('/json-target', (req, res) => {
      res.json({ ok: true, body: req.body });
    });
    app.use(errorHandler);

    const p2024Res = await request(app).get('/pool-exhausted');
    expect(p2024Res.status).toBe(503);
    expect(p2024Res.headers['retry-after']).toBe('2');
    expect(p2024Res.headers['x-request-id']).toBeTruthy();
    expect(p2024Res.body.error.code).toBe('DATABASE_UNAVAILABLE');
    expect(p2024Res.body.requestId).toBeTruthy();

    const p2028Res = await request(app).get('/tx-timeout');
    expect(p2028Res.status).toBe(503);
    expect(p2028Res.body.error.code).toBe('DATABASE_UNAVAILABLE');

    const vercelBadJson = await request(app).post('/vercel-bad-json');
    expect(vercelBadJson.status).toBe(400);
    expect(vercelBadJson.body.error.code).toBe('INVALID_JSON');

    const badJsonRes = await request(app)
      .post('/json-target')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(badJsonRes.status).toBe(400);
    expect(badJsonRes.body.error.code).toBe('INVALID_JSON');
  });

  it('rejects disallowed CORS origins with 403 Forbidden (not 500) and allows project previews', async () => {
    const app = createApp({
      env: TEST_ENV,
      prisma: { $queryRaw: async () => [{ '?column?': 1 }] },
    });

    const denied = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil-attacker.example.com');
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');

    expect(isAllowedOrigin('https://bright-global-grid-abc123.vercel.app', ['http://localhost:5173'])).toBe(true);
    expect(isAllowedOrigin('https://evil-attacker.example.com', ['http://localhost:5173'])).toBe(false);
  });

  it('retries idempotent DB reads once on transient P2024 and sanitizes leaked connection strings in logs', async () => {
    let attempts = 0;
    const result = await withDbReadRetry(async () => {
      attempts += 1;
      if (attempts === 1) {
        throw Object.assign(new Error('Timed out fetching a new connection from the connection pool'), { code: 'P2024' });
      }
      return 'recovered';
    }, 2);
    expect(result).toBe('recovered');
    expect(attempts).toBe(2);

    expect(isTransientDatabaseError({ name: 'PrismaClientInitializationError', message: "Can't reach database server" })).toBe(true);

    const sanitized = sanitizeLogText('Error connecting to postgresql://postgres:SuperSecretPass@db.host:5432/postgres with Bearer eyJhbGciOiJIUzI1NiJ9.abc.def');
    expect(sanitized).not.toContain('SuperSecretPass');
    expect(sanitized).toContain('postgresql://[REDACTED]');
    expect(sanitized).toContain('Bearer [REDACTED]');

    const check = await checkDatabaseConnectivity({
      $queryRaw: async () => {
        throw new Error('Failed connecting to postgresql://postgres:secret@host:5432/db');
      },
    });
    expect(check.connected).toBe(false);
    expect(check.error).not.toContain('secret');
  });
});
