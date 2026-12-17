import type { NextFunction, Request, Response } from 'express';
import type { AppDatabase } from '../db/database';
import { hashSessionToken, nowIso } from '../utils/crypto';

export interface AuthContext {
  userId: number;
  employeeId: number | null;
  email: string;
  role: 'employee' | 'team_leader' | 'hr' | 'manager' | 'finance' | 'pdo' | 'ceo';
  sessionId: string;
  fullName: string;
  employeeCode: string | null;
  departmentId: number | null;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export const SESSION_COOKIE_NAME = 'bgg_session';

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }
  return cookieHeader.split(';').reduce<Record<string, string>>((acc, part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      acc[key] = val;
    }
    return acc;
  }, {});
}

export function createAuthMiddleware(db: AppDatabase) {
  const requireAuth = (req: Request, res: Response, next: NextFunction) => {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (!rawToken) {
      res.status(401).json({ message: 'Authentication required. Please sign in.' });
      return;
    }

    const tokenHash = hashSessionToken(rawToken);
    const session = db.queryOne<{
      session_id: string;
      user_id: number;
      email: string;
      role: AuthContext['role'];
      is_active: number;
      expires_at: string;
      revoked_at: string | null;
      employee_id: number | null;
      full_name: string | null;
      employee_code: string | null;
      department_id: number | null;
    }>(
      `SELECT s.id AS session_id, s.user_id, s.expires_at, s.revoked_at,
              u.email, u.role, u.is_active,
              e.id AS employee_id, e.full_name, e.employee_code, e.department_id
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN employees e ON e.user_id = u.id
       WHERE s.token_hash = ?`,
      [tokenHash],
    );

    if (!session || session.revoked_at || !session.is_active) {
      res.status(401).json({ message: 'Session is invalid or has been revoked.' });
      return;
    }

    if (new Date(session.expires_at).getTime() <= Date.now()) {
      res.status(401).json({ message: 'Session has expired. Please sign in again.' });
      return;
    }

    req.auth = {
      userId: session.user_id,
      employeeId: session.employee_id,
      email: session.email,
      role: session.role,
      sessionId: session.session_id,
      fullName: session.full_name ?? session.email,
      employeeCode: session.employee_code,
      departmentId: session.department_id,
    };

    next();
  };

  const requireEmployee = (req: Request, res: Response, next: NextFunction) => {
    requireAuth(req, res, () => {
      if (!req.auth) {
        res.status(401).json({ message: 'Authentication required.' });
        return;
      }
      if (req.auth.role !== 'employee' || !req.auth.employeeId) {
        res.status(403).json({
          message: 'Forbidden: Employee Portal access requires a verified employee role.',
        });
        return;
      }
      next();
    });
  };

  const requireTeamLeader = (req: Request, res: Response, next: NextFunction) => {
    requireAuth(req, res, () => {
      if (!req.auth) {
        res.status(401).json({ message: 'Authentication required.' });
        return;
      }
      if (req.auth.role !== 'team_leader' || !req.auth.employeeId) {
        res.status(403).json({
          message: 'Forbidden: Team Leader Portal access requires a verified team_leader role.',
        });
        return;
      }
      next();
    });
  };

  const requireManager = (req: Request, res: Response, next: NextFunction) => {
    requireAuth(req, res, () => {
      if (!req.auth) {
        res.status(401).json({ message: 'Authentication required.' });
        return;
      }
      if (req.auth.role !== 'manager' || !req.auth.employeeId) {
        res.status(403).json({
          message: 'Forbidden: Manager Portal access requires a verified manager role.',
        });
        return;
      }
      next();
    });
  };

  const requireHr = (req: Request, res: Response, next: NextFunction) => {
    requireAuth(req, res, () => {
      if (!req.auth) {
        res.status(401).json({ message: 'Authentication required.' });
        return;
      }
      if (req.auth.role !== 'hr' || !req.auth.employeeId) {
        res.status(403).json({
          message: 'Forbidden: HR Portal access requires a verified hr role.',
        });
        return;
      }
      next();
    });
  };

  const requireFinance = (req: Request, res: Response, next: NextFunction) => {
    requireAuth(req, res, () => {
      if (!req.auth) {
        res.status(401).json({ message: 'Authentication required.' });
        return;
      }
      if (req.auth.role !== 'finance' || !req.auth.employeeId) {
        res.status(403).json({
          message: 'Forbidden: Finance Portal access requires a verified finance role.',
        });
        return;
      }
      next();
    });
  };

  const requirePdo = (req: Request, res: Response, next: NextFunction) => {
    requireAuth(req, res, () => {
      if (!req.auth) {
        res.status(401).json({ message: 'Authentication required.' });
        return;
      }
      if (req.auth.role !== 'pdo' || !req.auth.employeeId) {
        res.status(403).json({
          message: 'Forbidden: PDO Portal access requires a verified pdo role.',
        });
        return;
      }
      next();
    });
  };

  const requireCeo = (req: Request, res: Response, next: NextFunction) => {
    requireAuth(req, res, () => {
      if (!req.auth) {
        res.status(401).json({ message: 'Authentication required.' });
        return;
      }
      if (req.auth.role !== 'ceo' || !req.auth.employeeId) {
        res.status(403).json({
          message: 'Forbidden: CEO Portal access requires a verified ceo role.',
        });
        return;
      }
      next();
    });
  };

  return {
    requireAuth,
    requireEmployee,
    requireTeamLeader,
    requireManager,
    requireHr,
    requireFinance,
    requirePdo,
    requireCeo,
  };
}

export function writeAuditLog(
  db: AppDatabase,
  params: {
    userId: number | null;
    employeeId: number | null;
    action: string;
    entityType: string;
    entityId: string | number;
    details: Record<string, unknown>;
    ipAddress?: string;
  },
): void {
  db.run(
    `INSERT INTO audit_logs (user_id, employee_id, action, entity_type, entity_id, details_json, ip_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      params.userId,
      params.employeeId,
      params.action,
      params.entityType,
      String(params.entityId),
      JSON.stringify(params.details),
      params.ipAddress ?? '127.0.0.1',
      nowIso(),
    ],
  );
}
