import { describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { hashJwtToken, createAuthMiddleware } from '../src/middleware/auth.js';
import { validateBody } from '../src/middleware/validate.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import express from 'express';
import cookieParser from 'cookie-parser';

const TEST_ENV = loadEnv({
  NODE_ENV: 'test',
  PORT: '5000',
  DATABASE_URL: 'postgresql://user:pass@localhost:6543/postgres?pgbouncer=true',
  DIRECT_URL: 'postgresql://user:pass@localhost:5432/postgres',
  JWT_SECRET: 'test-jwt-secret-key-with-at-least-32-chars',
  CORS_ORIGIN: 'http://localhost:5173',
});

describe('Phase 1 Backend Foundation', () => {
  it('fails loadEnv cleanly when DATABASE_URL or JWT_SECRET is invalid', () => {
    expect(() => loadEnv({ DATABASE_URL: 'sqlite://invalid', JWT_SECRET: 'short' })).toThrow(/DATABASE_URL/);
  });

  it('returns 200 on GET /api/health when PostgreSQL responds and 503 when disconnected', async () => {
    const healthyApp = createApp({
      env: TEST_ENV,
      prisma: { $queryRaw: async () => [{ '?column?': 1 }] },
    });
    const okRes = await request(healthyApp).get('/api/health');
    expect(okRes.status).toBe(200);
    expect(okRes.body.success).toBe(true);
    expect(okRes.body.data.database).toBe('connected');

    const degradedApp = createApp({
      env: TEST_ENV,
      prisma: {
        $queryRaw: async () => {
          throw new Error('ECONNREFUSED 127.0.0.1:5432');
        },
      },
    });
    const errRes = await request(degradedApp).get('/api/health');
    expect(errRes.status).toBe(503);
    expect(errRes.body.success).toBe(false);
    expect(errRes.body.data.database).toBe('disconnected');
  });

  it('enforces Zod request validation and JWT HttpOnly cookie permission RBAC middleware', async () => {
    const app = express();
    app.use(express.json());
    app.use(cookieParser());

    const adminUserId = '11111111-1111-4111-8111-111111111111';
    const hrUserId = '22222222-2222-4222-8222-222222222222';
    const adminSessionId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const hrSessionId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

    const hrToken = jwt.sign(
      { sub: hrUserId, sessionId: hrSessionId, email: 'hr@bgg.com' },
      TEST_ENV.JWT_SECRET,
    );
    const adminToken = jwt.sign(
      { sub: adminUserId, sessionId: adminSessionId, email: 'admin@bgg.com' },
      TEST_ENV.JWT_SECRET,
    );

    const mockPrisma = {
      session: {
        findUnique: async (args: { where?: { id?: string } }) => {
          const sid = args?.where?.id;
          if (sid === hrSessionId) {
            return {
              id: hrSessionId,
              userId: hrUserId,
              tokenHash: hashJwtToken(hrToken),
              expiresAt: new Date(Date.now() + 3600_000),
              revokedAt: null,
              user: {
                id: hrUserId,
                email: 'hr@bgg.com',
                role: 'hr',
                isActive: true,
                status: 'ACTIVE',
                mfaEnabled: false,
                employee: { id: '33333333-3333-4333-8333-333333333333', employeeCode: 'BGG-HR', fullName: 'HR User', departmentId: '44444444-4444-4444-8444-444444444444' },
                userRoles: [
                  {
                    role: {
                      name: 'HR',
                      isPrivileged: false,
                      rolePermissions: [{ permission: { permissionKey: 'employee.create' } }],
                    },
                  },
                ],
              },
            };
          }
          if (sid === adminSessionId) {
            return {
              id: adminSessionId,
              userId: adminUserId,
              tokenHash: hashJwtToken(adminToken),
              expiresAt: new Date(Date.now() + 3600_000),
              revokedAt: null,
              user: {
                id: adminUserId,
                email: 'admin@bgg.com',
                role: 'admin',
                isActive: true,
                status: 'ACTIVE',
                mfaEnabled: false,
                employee: null,
                userRoles: [
                  {
                    role: {
                      name: 'ADMIN',
                      isPrivileged: true,
                      rolePermissions: [
                        { permission: { permissionKey: 'employee.create' } },
                        { permission: { permissionKey: 'role.assign' } },
                      ],
                    },
                  },
                ],
              },
            };
          }
          return null;
        },
      },
    };

    const { authenticate, requireRoles, requirePermissions } = createAuthMiddleware({
      jwtSecret: TEST_ENV.JWT_SECRET,
      cookieName: TEST_ENV.COOKIE_NAME,
      allowedOrigins: ['http://localhost:5173'],
      prisma: mockPrisma,
    });

    const CreateUserBody = z.object({ email: z.string().email(), fullName: z.string().min(2) });
    app.post(
      '/test/admin/users',
      authenticate,
      requireRoles('ADMIN'),
      requirePermissions('employee.create', 'role.assign'),
      validateBody(CreateUserBody),
      (_req, res) => res.status(201).json({ success: true }),
    );
    app.use(errorHandler);

    // Unauthenticated
    expect((await request(app).post('/test/admin/users').send({})).status).toBe(401);

    // HR token lacking ADMIN role & role.assign permission
    const hrRes = await request(app)
      .post('/test/admin/users')
      .set('Cookie', `${TEST_ENV.COOKIE_NAME}=${hrToken}`)
      .send({ email: 'new@bgg.com', fullName: 'New User' });
    expect(hrRes.status).toBe(403);

    // Admin token with invalid Zod body -> 422
    const badBody = await request(app)
      .post('/test/admin/users')
      .set('Cookie', `${TEST_ENV.COOKIE_NAME}=${adminToken}`)
      .send({ email: 'not-an-email', fullName: 'A' });
    expect(badBody.status).toBe(422);
    expect(badBody.body.error.code).toBe('VALIDATION_ERROR');

    // Valid Admin request -> 201
    const goodRes = await request(app)
      .post('/test/admin/users')
      .set('Cookie', `${TEST_ENV.COOKIE_NAME}=${adminToken}`)
      .send({ email: 'valid@bgg.com', fullName: 'Valid Employee' });
    expect(goodRes.status).toBe(201);
  });
});
