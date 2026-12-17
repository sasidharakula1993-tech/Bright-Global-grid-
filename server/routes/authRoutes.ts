import crypto from 'node:crypto';
import { Router } from 'express';
import type { AppDatabase } from '../db/database';
import {
  SESSION_COOKIE_NAME,
  createAuthMiddleware,
  parseCookies,
  writeAuditLog,
} from '../middleware/auth';
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  nowIso,
  verifyPassword,
} from '../utils/crypto';

const VALID_ROLES = new Set([
  'employee',
  'team_leader',
  'hr',
  'manager',
  'finance',
  'pdo',
  'ceo',
]);

// Simple sliding-window rate limiter for auth endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests = 25, windowMs = 60_000): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) {
    return false;
  }
  bucket.count += 1;
  return true;
}

export function createAuthRoutes(db: AppDatabase): Router {
  const router = Router();
  const { requireAuth } = createAuthMiddleware(db);

  router.post('/login', (req, res) => {
    const ip = req.ip || '127.0.0.1';
    if (!checkRateLimit(`login:${ip}`, 30, 60_000)) {
      res.status(429).json({
        message: 'Too many authentication attempts. Please wait a minute before retrying.',
      });
      return;
    }

    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const rememberMe = Boolean(req.body?.rememberMe);
    const requestedRole = String(req.body?.requestedRole ?? '').trim().toLowerCase();
    const userAgent = String(req.headers['user-agent'] ?? 'Unknown Browser').slice(0, 200);

    if (!email || !password) {
      res.status(400).json({ message: 'Email and password are required.' });
      return;
    }

    if (requestedRole && !VALID_ROLES.has(requestedRole)) {
      res.status(400).json({ message: 'Invalid requested login role.' });
      return;
    }

    const user = db.queryOne<{
      id: number;
      email: string;
      password_hash: string;
      password_salt: string;
      role: string;
      is_active: number;
    }>('SELECT id, email, password_hash, password_salt, role, is_active FROM users WHERE lower(email) = ?', [
      email,
    ]);

    if (!user || !user.is_active || !verifyPassword(password, user.password_hash, user.password_salt)) {
      db.run(
        `INSERT INTO login_history (user_id, email, status, ip_address, user_agent, created_at)
         VALUES (?, ?, 'FAILED_INVALID_CREDENTIALS', ?, ?, ?)`,
        [user?.id ?? null, email, ip, userAgent, nowIso()],
      );
      res.status(401).json({ message: 'Invalid email address or password.' });
      return;
    }

    if (requestedRole && user.role !== requestedRole) {
      db.run(
        `INSERT INTO login_history (user_id, email, status, ip_address, user_agent, created_at)
         VALUES (?, ?, 'BLOCKED_ROLE_MISMATCH', ?, ?, ?)`,
        [user.id, email, ip, userAgent, nowIso()],
      );
      res.status(403).json({
        assignedRole: user.role,
        message: `Access denied: your account is verified for the ${user.role.toUpperCase()} portal, not ${requestedRole.toUpperCase()}.`,
      });
      return;
    }

    const emp = db.queryOne<{
      id: number;
      full_name: string;
      employee_code: string;
    }>('SELECT id, full_name, employee_code FROM employees WHERE user_id = ?', [user.id]);

    const rawToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const sessionId = crypto.randomUUID();
    const ttlMs = rememberMe ? 7 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();

    db.run(
      `INSERT INTO sessions (id, user_id, token_hash, user_agent, ip_address, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [sessionId, user.id, tokenHash, userAgent, ip, expiresAt, nowIso()],
    );

    db.run(
      `INSERT INTO login_history (user_id, email, status, ip_address, user_agent, created_at)
       VALUES (?, ?, 'SUCCESS', ?, ?, ?)`,
      [user.id, email, ip, userAgent, nowIso()],
    );

    writeAuditLog(db, {
      userId: user.id,
      employeeId: emp?.id ?? null,
      action: 'LOGIN_SUCCESS',
      entityType: 'session',
      entityId: sessionId,
      details: { role: user.role, rememberMe },
      ipAddress: ip,
    });

    res.cookie(SESSION_COOKIE_NAME, rawToken, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: ttlMs,
    });

    res.json({
      user: {
        id: String(user.id),
        employeeId: emp?.id ?? null,
        employeeCode: emp?.employee_code ?? null,
        name: emp?.full_name ?? user.email,
        email: user.email,
        assignedRole: user.role,
      },
      message: `Authenticated as ${emp?.full_name ?? user.email}.`,
    });
  });

  router.get('/me', requireAuth, (req, res) => {
    const auth = req.auth!;
    res.json({
      user: {
        id: String(auth.userId),
        employeeId: auth.employeeId,
        employeeCode: auth.employeeCode,
        name: auth.fullName,
        email: auth.email,
        assignedRole: auth.role,
      },
    });
  });

  router.post('/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (rawToken) {
      const tokenHash = hashSessionToken(rawToken);
      db.run('UPDATE sessions SET revoked_at = ? WHERE token_hash = ?', [nowIso(), tokenHash]);
    }
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.json({ message: 'Signed out cleanly.' });
  });

  router.post('/forgot-password', (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      res.status(400).json({ message: 'Please provide a valid email address.' });
      return;
    }

    writeAuditLog(db, {
      userId: null,
      employeeId: null,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'user',
      entityId: email,
      details: { note: 'Password recovery email dispatch requires SMTP integration.' },
      ipAddress: req.ip,
    });

    res.json({
      message:
        'If an active Bright Grid Global account matches that email, password recovery instructions have been queued.',
    });
  });

  router.post('/change-password', requireAuth, (req, res) => {
    const auth = req.auth!;
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');

    if (!currentPassword || newPassword.length < 8) {
      res.status(400).json({
        message: 'Current password and a new password of at least 8 characters are required.',
      });
      return;
    }

    const user = db.queryOne<{ id: number; password_hash: string; password_salt: string }>(
      'SELECT id, password_hash, password_salt FROM users WHERE id = ?',
      [auth.userId],
    );
    if (!user || !verifyPassword(currentPassword, user.password_hash, user.password_salt)) {
      res.status(401).json({ message: 'Current password is incorrect.' });
      return;
    }

    const next = hashPassword(newPassword);
    db.run('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?', [
      next.hash,
      next.salt,
      auth.userId,
    ]);

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'PASSWORD_CHANGED',
      entityType: 'user',
      entityId: auth.userId,
      details: {},
      ipAddress: req.ip,
    });

    res.json({ message: 'Password updated successfully.' });
  });

  router.get('/sessions', requireAuth, (req, res) => {
    const auth = req.auth!;
    const sessions = db.queryAll<{
      id: string;
      user_agent: string;
      ip_address: string;
      expires_at: string;
      revoked_at: string | null;
      created_at: string;
    }>(
      `SELECT id, user_agent, ip_address, expires_at, revoked_at, created_at
       FROM sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`,
      [auth.userId],
    );

    const history = db.queryAll<{
      id: number;
      status: string;
      ip_address: string;
      user_agent: string;
      created_at: string;
    }>(
      `SELECT id, status, ip_address, user_agent, created_at
       FROM login_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`,
      [auth.userId],
    );

    const userRow = db.queryOne<{ mfa_enabled: number }>(
      'SELECT mfa_enabled FROM users WHERE id = ?',
      [auth.userId],
    );

    res.json({
      currentSessionId: auth.sessionId,
      mfaEnabled: Boolean(userRow?.mfa_enabled),
      sessions: sessions.map((s) => ({
        ...s,
        isCurrent: s.id === auth.sessionId,
      })),
      loginHistory: history,
    });
  });

  router.post('/sessions/:sessionId/revoke', requireAuth, (req, res) => {
    const auth = req.auth!;
    const targetId = String(req.params.sessionId ?? '');
    const result = db.run(
      'UPDATE sessions SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL',
      [nowIso(), targetId, auth.userId],
    );
    if (result.changes === 0) {
      res.status(404).json({ message: 'Session not found or already revoked.' });
      return;
    }

    writeAuditLog(db, {
      userId: auth.userId,
      employeeId: auth.employeeId,
      action: 'SESSION_REVOKED',
      entityType: 'session',
      entityId: targetId,
      details: {},
      ipAddress: req.ip,
    });

    res.json({ message: 'Session revoked successfully.' });
  });

  return router;
}
