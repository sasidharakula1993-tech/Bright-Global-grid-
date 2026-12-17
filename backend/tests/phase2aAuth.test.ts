import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import type { AuthServicePrisma, AuthServiceUserRecord } from '../src/services/authService.js';
import type { DatabaseProbeClient } from '../src/config/prisma.js';
import { encodeLegacyScryptCredential } from '../src/utils/password.js';

const TEST_ENV = loadEnv({
  NODE_ENV: 'test',
  PORT: '5000',
  DATABASE_URL: 'postgresql://user:pass@localhost:6543/postgres?pgbouncer=true',
  DIRECT_URL: 'postgresql://user:pass@localhost:5432/postgres',
  JWT_SECRET: 'phase2a-test-jwt-secret-key-over-32-chars',
  JWT_EXPIRES_IN: '12h',
  COOKIE_NAME: 'bgg_v1_session',
  COOKIE_SECURE: 'false',
  CORS_ORIGIN: 'http://localhost:5173',
});

interface FakeSessionRow {
  id: string;
  userId: string;
  tokenHash: string;
  userAgent: string;
  ipAddress: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

function makeStatefulPrisma(initialUsers: AuthServiceUserRecord[]): {
  prisma: DatabaseProbeClient & AuthServicePrisma;
  users: AuthServiceUserRecord[];
  sessions: FakeSessionRow[];
  loginHistory: Array<Record<string, unknown>>;
  auditLogs: Array<Record<string, unknown>>;
} {
  const users = initialUsers.map((u) => structuredClone(u));
  const sessions: FakeSessionRow[] = [];
  const loginHistory: Array<Record<string, unknown>> = [];
  const auditLogs: Array<Record<string, unknown>> = [];

  const prisma: DatabaseProbeClient & AuthServicePrisma = {
    async $queryRaw() {
      return [{ '?column?': 1 }];
    },
    user: {
      async findFirst(args: Record<string, any>) {
        const emailEq = String(args?.where?.email?.equals ?? '').toLowerCase();
        return users.find((u) => u.email.toLowerCase() === emailEq) ?? null;
      },
      async findUnique(args: Record<string, any>) {
        const id = args?.where?.id;
        const found = users.find((u) => u.id === id);
        if (!found) return null;
        return {
          id: found.id,
          passwordHash: found.passwordHash,
          mfaEnabled: found.mfaEnabled,
        };
      },
      async update(args: Record<string, any>) {
        const id = args?.where?.id;
        const found = users.find((u) => u.id === id);
        if (!found) throw new Error('User not found');
        if (args?.data?.passwordHash) {
          found.passwordHash = args.data.passwordHash;
        }
        return found;
      },
    },
    session: {
      async findUnique(args: Record<string, any>) {
        const sid = args?.where?.id;
        const th = args?.where?.tokenHash;
        const s = sessions.find((row) => (sid ? row.id === sid : row.tokenHash === th));
        if (!s) return null;
        const user = users.find((u) => u.id === s.userId) ?? null;
        return {
          ...s,
          user,
        };
      },
      async create(args: Record<string, any>) {
        const row: FakeSessionRow = {
          id: args.data.id,
          userId: args.data.userId,
          tokenHash: args.data.tokenHash,
          userAgent: args.data.userAgent ?? '',
          ipAddress: args.data.ipAddress ?? '',
          expiresAt: args.data.expiresAt,
          revokedAt: null,
          createdAt: new Date(),
        };
        sessions.push(row);
        return row;
      },
      async findMany(args: Record<string, any>) {
        return sessions
          .filter((s) => s.userId === args?.where?.userId)
          .slice()
          .reverse();
      },
      async updateMany(args: Record<string, any>) {
        let count = 0;
        for (const s of sessions) {
          const matchId = !args?.where?.id
            ? true
            : typeof args.where.id === 'string'
              ? s.id === args.where.id
              : args.where.id?.not
                ? s.id !== args.where.id.not
                : true;
          const matchUser = !args?.where?.userId || s.userId === args.where.userId;
          const matchToken = !args?.where?.tokenHash || s.tokenHash === args.where.tokenHash;
          const matchRevoked = args?.where?.revokedAt === null ? s.revokedAt === null : true;
          if (matchId && matchUser && matchToken && matchRevoked) {
            s.revokedAt = args.data.revokedAt;
            count += 1;
          }
        }
        return { count };
      },
    },
    loginHistory: {
      async create(args: Record<string, any>) {
        const row = { id: crypto.randomUUID(), createdAt: new Date(), ...args.data };
        loginHistory.push(row);
        return row;
      },
      async findMany(args: Record<string, any>) {
        return loginHistory
          .filter((l) => l.userId === args?.where?.userId)
          .slice()
          .reverse() as Array<{
          id: string;
          status: string;
          ipAddress: string;
          userAgent: string;
          createdAt: Date;
        }>;
      },
    },
    auditLog: {
      async create(args: Record<string, any>) {
        const row = { id: crypto.randomUUID(), createdAt: new Date(), ...args.data };
        auditLogs.push(row);
        return row;
      },
    },
    async $transaction<T>(fn: (tx: AuthServicePrisma) => Promise<T>): Promise<T> {
      return fn(prisma);
    },
  };

  return { prisma, users, sessions, loginHistory, auditLogs };
}

function makeScryptUser(overrides: Partial<AuthServiceUserRecord> = {}): AuthServiceUserRecord {
  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = crypto.scryptSync('Employee@2026', saltHex, 64).toString('hex');
  return {
    id: '10000000-0000-4000-8000-000000000001',
    email: 'alex.morgan@brightgridglobal.com',
    passwordHash: encodeLegacyScryptCredential(saltHex, hashHex),
    role: 'employee',
    isActive: true,
    status: 'ACTIVE',
    mfaEnabled: true,
    employee: {
      id: '20000000-0000-4000-8000-000000000001',
      employeeCode: 'BGG-0001',
      fullName: 'Alex Morgan',
      departmentId: '30000000-0000-4000-8000-000000000001',
    },
    userRoles: [
      {
        role: {
          name: 'EMPLOYEE',
          isPrivileged: false,
          rolePermissions: [
            { permission: { permissionKey: 'attendance.update' } },
            { permission: { permissionKey: 'leave.create' } },
            { permission: { permissionKey: 'task.update' } },
          ],
        },
      },
    ],
    ...overrides,
  };
}

describe('Phase 2A DB-Backed Authentication & Session Lifecycle', () => {
  it('verifies legacy $legacy-scrypt$ login, upgrades hash to Argon2id, returns top-level user & assignedRole, and supports /me + /sessions + /logout', async () => {
    const store = makeStatefulPrisma([makeScryptUser()]);
    const app = createApp({ env: TEST_ENV, prisma: store.prisma });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'alex.morgan@brightgridglobal.com',
      password: 'Employee@2026',
      requestedRole: 'employee',
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user).toMatchObject({
      id: '10000000-0000-4000-8000-000000000001',
      employeeId: '20000000-0000-4000-8000-000000000001',
      employeeCode: 'BGG-0001',
      name: 'Alex Morgan',
      email: 'alex.morgan@brightgridglobal.com',
      assignedRole: 'employee',
    });
    expect(loginRes.body.user.passwordHash).toBeUndefined();
    expect(store.users[0].passwordHash?.startsWith('$argon2id$')).toBe(true);
    expect(store.sessions).toHaveLength(1);
    expect(store.auditLogs.some((a) => a.action === 'LOGIN_SUCCESS')).toBe(true);

    const cookieHeader = loginRes.headers['set-cookie'][0];
    expect(cookieHeader).toContain('bgg_v1_session=');
    expect(cookieHeader).toContain('HttpOnly');

    // /api/auth/me works with cookie
    const meRes = await request(app).get('/api/auth/me').set('Cookie', cookieHeader);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.assignedRole).toBe('employee');
    expect(meRes.body.user.roles).toEqual(['EMPLOYEE']);

    // /api/auth/sessions returns session & login history
    const sessRes = await request(app).get('/api/auth/sessions').set('Cookie', cookieHeader);
    expect(sessRes.status).toBe(200);
    expect(sessRes.body.sessions).toHaveLength(1);
    expect(sessRes.body.sessions[0].isCurrent).toBe(true);

    // Subsequent login works directly with upgraded Argon2id hash
    const secondLogin = await request(app).post('/api/auth/login').send({
      email: 'alex.morgan@brightgridglobal.com',
      password: 'Employee@2026',
      rememberMe: true,
    });
    expect(secondLogin.status).toBe(200);

    // Logout revokes DB session and subsequent /me fails with 401
    const logoutRes = await request(app).post('/api/auth/logout').set('Cookie', cookieHeader);
    expect(logoutRes.status).toBe(200);
    const afterLogoutMe = await request(app).get('/api/auth/me').set('Cookie', cookieHeader);
    expect(afterLogoutMe.status).toBe(401);
  });

  it('rejects invalid password, role mismatch (403 after password check), inactive user, and non-ACTIVE AccountStatus', async () => {
    const inactiveUser = makeScryptUser({
      id: '10000000-0000-4000-8000-000000000002',
      email: 'inactive@brightgridglobal.com',
      isActive: false,
    });
    const suspendedUser = makeScryptUser({
      id: '10000000-0000-4000-8000-000000000003',
      email: 'suspended@brightgridglobal.com',
      status: 'SUSPENDED',
    });
    const activeEmp = makeScryptUser();

    const store = makeStatefulPrisma([activeEmp, inactiveUser, suspendedUser]);
    const app = createApp({ env: TEST_ENV, prisma: store.prisma });

    const badPw = await request(app).post('/api/auth/login').send({
      email: 'alex.morgan@brightgridglobal.com',
      password: 'WrongPassword!',
      requestedRole: 'ceo',
    });
    expect(badPw.status).toBe(401);
    expect(badPw.body.assignedRole).toBeUndefined();

    const roleMismatch = await request(app).post('/api/auth/login').send({
      email: 'alex.morgan@brightgridglobal.com',
      password: 'Employee@2026',
      requestedRole: 'ceo',
    });
    expect(roleMismatch.status).toBe(403);
    expect(roleMismatch.body.assignedRole).toBe('employee');

    const inactiveLogin = await request(app).post('/api/auth/login').send({
      email: 'inactive@brightgridglobal.com',
      password: 'Employee@2026',
    });
    expect(inactiveLogin.status).toBe(401);

    const suspendedLogin = await request(app).post('/api/auth/login').send({
      email: 'suspended@brightgridglobal.com',
      password: 'Employee@2026',
    });
    expect(suspendedLogin.status).toBe(401);
  });

  it('rejects expired JWT, revoked DB session, expired DB session, and deactivated/suspended user on /me and /sessions/:id/revoke', async () => {
    const store = makeStatefulPrisma([makeScryptUser()]);
    const app = createApp({ env: TEST_ENV, prisma: store.prisma });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'alex.morgan@brightgridglobal.com',
      password: 'Employee@2026',
    });
    const cookieHeader = loginRes.headers['set-cookie'][0];

    // 1. Expired JWT
    const expiredJwt = jwt.sign(
      {
        sub: store.users[0].id,
        sessionId: store.sessions[0].id,
        email: store.users[0].email,
      },
      TEST_ENV.JWT_SECRET,
      { expiresIn: -10 },
    );
    const expiredJwtRes = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `${TEST_ENV.COOKIE_NAME}=${expiredJwt}`);
    expect(expiredJwtRes.status).toBe(401);

    // 2. Expired DB session (even with valid JWT!)
    store.sessions[0].expiresAt = new Date(Date.now() - 10_000);
    expect((await request(app).get('/api/auth/me').set('Cookie', cookieHeader)).status).toBe(401);

    // Restore expiry, revoke session in DB -> 401
    store.sessions[0].expiresAt = new Date(Date.now() + 3600_000);
    store.sessions[0].revokedAt = new Date();
    expect((await request(app).get('/api/auth/me').set('Cookie', cookieHeader)).status).toBe(401);

    // Restore session, deactivate user -> 401
    store.sessions[0].revokedAt = null;
    store.users[0].isActive = false;
    expect((await request(app).get('/api/auth/me').set('Cookie', cookieHeader)).status).toBe(401);

    // Restore isActive, set status = DEACTIVATED -> 401
    store.users[0].isActive = true;
    store.users[0].status = 'DEACTIVATED';
    expect((await request(app).get('/api/auth/me').set('Cookie', cookieHeader)).status).toBe(401);

    // Restore active status and verify UUID param validation on revoke
    store.users[0].status = 'ACTIVE';
    const invalidUuidRes = await request(app)
      .post('/api/auth/sessions/not-a-uuid/revoke')
      .set('Cookie', cookieHeader);
    expect(invalidUuidRes.status).toBe(422);

    // Valid second session can be revoked by UUID, then rejects 404 on duplicate revoke
    const login2 = await request(app).post('/api/auth/login').send({
      email: 'alex.morgan@brightgridglobal.com',
      password: 'Employee@2026',
    });
    const session2Id = store.sessions[1].id;
    const revokeOk = await request(app)
      .post(`/api/auth/sessions/${session2Id}/revoke`)
      .set('Cookie', cookieHeader);
    expect(revokeOk.status).toBe(200);

    const revokeAgain = await request(app)
      .post(`/api/auth/sessions/${session2Id}/revoke`)
      .set('Cookie', cookieHeader);
    expect(revokeAgain.status).toBe(404);
    expect((await request(app).get('/api/auth/me').set('Cookie', login2.headers['set-cookie'][0])).status).toBe(401);
  });

  it('supports /change-password (revoking other sessions), /forgot-password, and auth rate limiting (429)', async () => {
    const store = makeStatefulPrisma([makeScryptUser()]);
    const { createAuthRateLimiter } = await import('../src/middleware/rateLimiters.js');
    const app = createApp({
      env: TEST_ENV,
      prisma: store.prisma,
      authRateLimiter: createAuthRateLimiter({ windowMs: 60_000, max: 5 }),
    });

    const loginA = await request(app).post('/api/auth/login').send({
      email: 'alex.morgan@brightgridglobal.com',
      password: 'Employee@2026',
    });
    const loginB = await request(app).post('/api/auth/login').send({
      email: 'alex.morgan@brightgridglobal.com',
      password: 'Employee@2026',
    });
    const cookieA = loginA.headers['set-cookie'][0];
    const cookieB = loginB.headers['set-cookie'][0];

    const cpRes = await request(app)
      .post('/api/auth/change-password')
      .set('Cookie', cookieA)
      .send({ currentPassword: 'Employee@2026', newPassword: 'NewStrongPass@2026' });
    expect(cpRes.status).toBe(200);

    // Current session A stays valid, other session B is revoked
    expect((await request(app).get('/api/auth/me').set('Cookie', cookieA)).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set('Cookie', cookieB)).status).toBe(401);

    const forgotRes = await request(app).post('/api/auth/forgot-password').send({
      email: 'alex.morgan@brightgridglobal.com',
    });
    expect(forgotRes.status).toBe(200);
    expect(store.auditLogs.some((a) => a.action === 'PASSWORD_RESET_REQUESTED')).toBe(true);

    // Remaining requests hit max=5 limiter -> 429
    const r4 = await request(app).post('/api/auth/forgot-password').send({ email: 'a@b.com' });
    const r5 = await request(app).post('/api/auth/forgot-password').send({ email: 'a@b.com' });
    const r6 = await request(app).post('/api/auth/forgot-password').send({ email: 'a@b.com' });
    expect(r4.status).toBe(200);
    expect(r5.status).toBe(200);
    expect(r6.status).toBe(429);
  });
});
