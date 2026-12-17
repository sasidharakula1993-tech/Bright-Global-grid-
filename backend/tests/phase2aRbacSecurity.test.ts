import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  assertCanAssignRole,
  createAuthMiddleware,
  hashJwtToken,
  type DbSessionWithAuthGraph,
} from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { validateParams } from '../src/middleware/validate.js';
import { UuidParamSchema } from '../src/utils/dto.js';
import {
  buildSafeCsv,
  escapeHtml,
  sanitizeCsvCell,
  sendSafeExport,
  validateExportFormat,
} from '../src/utils/exportSecurity.js';

const JWT_SECRET = 'phase2a-rbac-security-test-secret-32-plus';
const COOKIE_NAME = 'bgg_v1_session';

function makeAuthHarness(sessionGraphBuilder: (sid: string) => DbSessionWithAuthGraph | null) {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());

  const { authenticate, requireRole, requirePermission } = createAuthMiddleware({
    jwtSecret: JWT_SECRET,
    cookieName: COOKIE_NAME,
    allowedOrigins: ['http://localhost:5173'],
    prisma: {
      session: {
        async findUnique(args: Record<string, any>) {
          return sessionGraphBuilder(args?.where?.id);
        },
      },
    },
  });

  app.get('/finance/payroll', authenticate, requireRole('FINANCE'), requirePermission('payroll.manage'), (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/ceo/goals', authenticate, requireRole('CEO'), requirePermission('project.manage'), (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/items/:id', authenticate, validateParams(UuidParamSchema), (req, res) => {
    res.json({ id: req.params.id });
  });

  app.get('/export', authenticate, (req, res) => {
    const format = validateExportFormat(req.query.format ?? 'csv');
    if (format === 'html') {
      const safeTitle = escapeHtml(req.query.title ?? '<script>alert(1)</script>');
      sendSafeExport(res, {
        format: 'html',
        filenameBase: '../evil-report',
        content: `<html><body><h1>${safeTitle}</h1></body></html>`,
      });
      return;
    }
    const csv = buildSafeCsv(['Employee', 'Formula'], [['Alex', '=CMD("calc")']]);
    sendSafeExport(res, { format: 'csv', filenameBase: 'employees', content: csv });
  });

  app.use(errorHandler);
  return app;
}

describe('Phase 2A RBAC Enforcement, Privilege Escalation & Security Helpers', () => {
  it('blocks CEO (is_privileged=true) from Finance permission payroll.manage while allowing CEO permitted routes', async () => {
    const ceoUserId = '50000000-0000-4000-8000-000000000001';
    const ceoSessionId = '60000000-0000-4000-8000-000000000001';
    const ceoToken = jwt.sign({ sub: ceoUserId, sessionId: ceoSessionId, email: 'ceo@brightgridglobal.com' }, JWT_SECRET);

    const app = makeAuthHarness((sid) => {
      if (sid !== ceoSessionId) return null;
      return {
        id: ceoSessionId,
        userId: ceoUserId,
        tokenHash: hashJwtToken(ceoToken),
        expiresAt: new Date(Date.now() + 3600_000),
        revokedAt: null,
        user: {
          id: ceoUserId,
          email: 'ceo@brightgridglobal.com',
          role: 'ceo',
          isActive: true,
          status: 'ACTIVE',
          mfaEnabled: true,
          employee: {
            id: '70000000-0000-4000-8000-000000000001',
            employeeCode: 'BGG-CEO',
            fullName: 'CEO User',
            departmentId: '80000000-0000-4000-8000-000000000001',
          },
          userRoles: [
            {
              role: {
                name: 'CEO',
                isPrivileged: true,
                rolePermissions: [
                  { permission: { permissionKey: 'employee.read' } },
                  { permission: { permissionKey: 'project.manage' } },
                  { permission: { permissionKey: 'report.view' } },
                ],
              },
            },
          ],
        },
      };
    });

    // CEO lacks FINANCE role & payroll.manage permission -> 403 even with is_privileged=true
    const finRes = await request(app)
      .get('/finance/payroll')
      .set('Cookie', `${COOKIE_NAME}=${ceoToken}`);
    expect(finRes.status).toBe(403);

    // CEO permitted route works
    const ceoAllowed = await request(app)
      .post('/ceo/goals')
      .set('Cookie', `${COOKIE_NAME}=${ceoToken}`)
      .set('Origin', 'http://localhost:5173');
    expect(ceoAllowed.status).toBe(200);

    // CSRF Origin mismatch blocked (403)
    const csrfBlocked = await request(app)
      .post('/ceo/goals')
      .set('Cookie', `${COOKIE_NAME}=${ceoToken}`)
      .set('Origin', 'https://evil.example.com');
    expect(csrfBlocked.status).toBe(403);

    // UUID parameter validation rejects numeric SQLite IDs with 422
    const badUuid = await request(app)
      .get('/items/42')
      .set('Cookie', `${COOKIE_NAME}=${ceoToken}`);
    expect(badUuid.status).toBe(422);

    const validUuid = await request(app)
      .get('/items/90000000-0000-4000-8000-000000000001')
      .set('Cookie', `${COOKIE_NAME}=${ceoToken}`);
    expect(validUuid.status).toBe(200);
    expect(validUuid.body.id).toBe('90000000-0000-4000-8000-000000000001');
  });

  it('prevents HR from assigning ADMIN or CEO privileges while allowing ADMIN', () => {
    expect(() => assertCanAssignRole(['HR'], { name: 'ADMIN', isPrivileged: true })).toThrow(/privileged/i);
    expect(() => assertCanAssignRole(['HR'], { name: 'CEO', isPrivileged: true })).toThrow(/privileged/i);
    expect(() => assertCanAssignRole(['HR'], { name: 'EMPLOYEE', isPrivileged: false })).not.toThrow();
    expect(() => assertCanAssignRole(['ADMIN'], { name: 'ADMIN', isPrivileged: true })).not.toThrow();
    expect(() => assertCanAssignRole(['ADMIN'], { name: 'CEO', isPrivileged: true })).not.toThrow();
  });

  it('escapes HTML XSS payloads, sanitizes CSV formula injection, and sends safe export headers', async () => {
    expect(escapeHtml('<img src=x onerror="alert(1)">')).toBe('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(sanitizeCsvCell('=SUM(A1:A2)')).toBe('"\'=SUM(A1:A2)"');
    expect(sanitizeCsvCell('  +1+1')).toBe('"\'  +1+1"');
    expect(sanitizeCsvCell('-cmd')).toBe('"\'-cmd"');
    expect(sanitizeCsvCell('@RISK')).toBe('"\'@RISK"');
    expect(sanitizeCsvCell('Safe "Text"')).toBe('"Safe ""Text"""');

    const userId = '50000000-0000-4000-8000-000000000002';
    const sessionId = '60000000-0000-4000-8000-000000000002';
    const token = jwt.sign({ sub: userId, sessionId, email: 'hr@brightgridglobal.com' }, JWT_SECRET);

    const app = makeAuthHarness((sid) => {
      if (sid !== sessionId) return null;
      return {
        id: sessionId,
        userId,
        tokenHash: hashJwtToken(token),
        expiresAt: new Date(Date.now() + 3600_000),
        revokedAt: null,
        user: {
          id: userId,
          email: 'hr@brightgridglobal.com',
          role: 'hr',
          isActive: true,
          status: 'ACTIVE',
          mfaEnabled: false,
          employee: null,
          userRoles: [{ role: { name: 'HR', isPrivileged: false, rolePermissions: [] } }],
        },
      };
    });

    const htmlRes = await request(app)
      .get('/export?format=html&title=%3Cscript%3Ealert(1)%3C%2Fscript%3E')
      .set('Cookie', `${COOKIE_NAME}=${token}`);
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers['content-type']).toContain('text/html');
    expect(htmlRes.headers['x-content-type-options']).toBe('nosniff');
    expect(htmlRes.text).not.toContain('<script>');
    expect(htmlRes.text).toContain('&lt;script&gt;alert(1)&lt;&#x2F;script&gt;');

    const csvRes = await request(app)
      .get('/export?format=csv')
      .set('Cookie', `${COOKIE_NAME}=${token}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('"\'=CMD(""calc"")"');

    const badFormatRes = await request(app)
      .get('/export?format=exe')
      .set('Cookie', `${COOKIE_NAME}=${token}`);
    expect(badFormatRes.status).toBe(422);
  });
});
