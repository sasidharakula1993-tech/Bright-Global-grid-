import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { isAllowedOrigin, toLowerRole, toUpperRole, uuidSchema } from '../utils/dto.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import type { SupabaseAuthGateway } from '../services/supabaseAuthClient.js';

export interface AuthTokenPayload {
  sub: string;
  sessionId: string;
  email: string;
}

export interface AuthenticatedUserContext {
  userId: string;
  supabaseAuthUserId?: string | null;
  sessionId: string;
  email: string;
  assignedRole: string;
  roles: string[];
  permissions: string[];
  isPrivilegedRole: boolean;
  employeeId: string | null;
  employeeCode: string | null;
  departmentId: string | null;
  fullName: string;
}

declare global {
  namespace Express {
    interface Request {
      userAuth?: AuthenticatedUserContext;
    }
  }
}

export interface DbSessionWithAuthGraph {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  user: {
    id: string;
    email: string;
    role: string;
    isActive: boolean;
    status: string;
    mfaEnabled: boolean;
    employee: {
      id: string;
      employeeCode: string;
      fullName: string;
      departmentId: string;
    } | null;
    userRoles: Array<{
      role: {
        name: string;
        isPrivileged: boolean;
        rolePermissions: Array<{
          permission: {
            permissionKey: string;
          };
        }>;
      };
    }>;
  } | null;
}

export interface CustomAuthMiddlewarePrisma {
  session: {
    findUnique(args: Record<string, any>): Promise<DbSessionWithAuthGraph | null>;
  };
  user?: {
    findUnique(args: Record<string, any>): Promise<any>;
  };
}

export type AuthMiddlewarePrisma = PrismaClient | CustomAuthMiddlewarePrisma;

export interface AuthMiddlewareOptions {
  jwtSecret: string;
  cookieName: string;
  allowedOrigins: string[];
  prisma: AuthMiddlewarePrisma;
  supabaseGateway?: SupabaseAuthGateway | null;
}

export function hashJwtToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function extractOriginFromReferer(referer: string | undefined): string | null {
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

export function loadUserRbacFromGraph(user: NonNullable<DbSessionWithAuthGraph['user']>): {
  roles: string[];
  permissions: string[];
  isPrivilegedRole: boolean;
  assignedRole: string;
} {
  const roleSet = new Set<string>();
  const permSet = new Set<string>();
  let isPrivilegedRole = false;

  for (const ur of user.userRoles ?? []) {
    if (!ur?.role?.name) continue;
    const upperRole = toUpperRole(ur.role.name);
    roleSet.add(upperRole);
    if (ur.role.isPrivileged) {
      isPrivilegedRole = true;
    }
    for (const rp of ur.role.rolePermissions ?? []) {
      if (rp?.permission?.permissionKey) {
        permSet.add(rp.permission.permissionKey);
      }
    }
  }

  const roles = Array.from(roleSet);
  const permissions = Array.from(permSet);
  const primaryRole = roles[0] ? toLowerRole(roles[0]) : toLowerRole(user.role || 'employee');

  return {
    roles,
    permissions,
    isPrivilegedRole,
    assignedRole: primaryRole,
  };
}

export function createAuthMiddleware(options: AuthMiddlewareOptions) {
  const authenticate = async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    const cookieToken = req.cookies?.[options.cookieName];

    // Optional Supabase Bearer access-token authentication path (strictly verified via Supabase + PostgreSQL status/RBAC)
    if (!cookieToken && bearerToken && options.supabaseGateway) {
      try {
        const sbUser = await options.supabaseGateway.getUser(bearerToken);
        if (!sbUser) {
          next(new UnauthorizedError('Invalid or expired Supabase access token.'));
          return;
        }
        const prismaClient = options.prisma as CustomAuthMiddlewarePrisma;
        const dbUser = (
          prismaClient.user
            ? await prismaClient.user.findUnique({
                where: { supabaseAuthUserId: sbUser.id },
                select: {
                  id: true,
                  email: true,
                  role: true,
                  isActive: true,
                  status: true,
                  mfaEnabled: true,
                  employee: { select: { id: true, employeeCode: true, fullName: true, departmentId: true } },
                  userRoles: {
                    select: {
                      role: {
                        select: {
                          name: true,
                          isPrivileged: true,
                          rolePermissions: { select: { permission: { select: { permissionKey: true } } } },
                        },
                      },
                    },
                  },
                },
              })
            : null
        ) as DbSessionWithAuthGraph['user'];

        if (!dbUser || !dbUser.isActive || dbUser.status !== 'ACTIVE') {
          next(new UnauthorizedError('User account is not linked, inactive, or suspended.'));
          return;
        }

        const rbac = loadUserRbacFromGraph(dbUser);
        req.userAuth = {
          userId: dbUser.id,
          supabaseAuthUserId: sbUser.id,
          sessionId: `supabase:${sbUser.id}`,
          email: dbUser.email,
          assignedRole: rbac.assignedRole,
          roles: rbac.roles,
          permissions: rbac.permissions,
          isPrivilegedRole: rbac.isPrivilegedRole,
          employeeId: dbUser.employee?.id ?? null,
          employeeCode: dbUser.employee?.employeeCode ?? null,
          departmentId: dbUser.employee?.departmentId ?? null,
          fullName: dbUser.employee?.fullName ?? dbUser.email,
        };
        next();
        return;
      } catch (err) {
        next(err);
        return;
      }
    }

    const token = cookieToken;
    if (!token || typeof token !== 'string') {
      next(new UnauthorizedError('Authentication cookie missing. Please sign in.'));
      return;
    }

    let decoded: AuthTokenPayload;
    try {
      decoded = jwt.verify(token, options.jwtSecret) as AuthTokenPayload;
    } catch {
      next(new UnauthorizedError('Session token expired or invalid.'));
      return;
    }

    if (
      !decoded?.sub ||
      !decoded?.sessionId ||
      !uuidSchema.safeParse(decoded.sub).success ||
      !uuidSchema.safeParse(decoded.sessionId).success
    ) {
      next(new UnauthorizedError('Invalid authentication session payload.'));
      return;
    }

    // CSRF Origin/Referer verification for state-changing requests authenticated via cookies
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) {
      const origin = req.headers.origin;
      const refererOrigin = extractOriginFromReferer(
        typeof req.headers.referer === 'string' ? req.headers.referer : undefined,
      );
      if (origin && !isAllowedOrigin(origin, options.allowedOrigins)) {
        next(new ForbiddenError('CSRF origin verification failed.'));
        return;
      }
      if (!origin && refererOrigin && !isAllowedOrigin(refererOrigin, options.allowedOrigins)) {
        next(new ForbiddenError('CSRF referer verification failed.'));
        return;
      }
    }

    try {
      const session = await (options.prisma as CustomAuthMiddlewarePrisma).session.findUnique({
        where: { id: decoded.sessionId },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              role: true,
              isActive: true,
              status: true,
              mfaEnabled: true,
              employee: {
                select: {
                  id: true,
                  employeeCode: true,
                  fullName: true,
                  departmentId: true,
                },
              },
              userRoles: {
                select: {
                  role: {
                    select: {
                      name: true,
                      isPrivileged: true,
                      rolePermissions: {
                        select: {
                          permission: {
                            select: {
                              permissionKey: true,
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });

      const expectedTokenHash = hashJwtToken(token);
      if (
        !session ||
        session.userId !== decoded.sub ||
        session.tokenHash !== expectedTokenHash ||
        session.revokedAt !== null
      ) {
        next(new UnauthorizedError('Session is invalid or has been revoked.'));
        return;
      }

      if (session.expiresAt.getTime() <= Date.now()) {
        next(new UnauthorizedError('Session has expired. Please sign in again.'));
        return;
      }

      const user = session.user;
      if (!user || !user.isActive || user.status !== 'ACTIVE') {
        next(new UnauthorizedError('User account is inactive or suspended.'));
        return;
      }

      const rbac = loadUserRbacFromGraph(user);
      req.userAuth = {
        userId: user.id,
        sessionId: session.id,
        email: user.email,
        assignedRole: rbac.assignedRole,
        roles: rbac.roles,
        permissions: rbac.permissions,
        isPrivilegedRole: rbac.isPrivilegedRole,
        employeeId: user.employee?.id ?? null,
        employeeCode: user.employee?.employeeCode ?? null,
        departmentId: user.employee?.departmentId ?? null,
        fullName: user.employee?.fullName ?? user.email,
      };

      next();
    } catch (err) {
      next(err);
    }
  };

  /**
   * Authorizes users holding at least one explicitly matched RBAC role from PostgreSQL.
   */
  const requireRole = (...allowedRoles: string[]) => {
    const normalizedAllowed = allowedRoles.map(toUpperRole);
    return (req: Request, _res: Response, next: NextFunction): void => {
      if (!req.userAuth) {
        next(new UnauthorizedError());
        return;
      }
      const hasRole = req.userAuth.roles.some((r) => normalizedAllowed.includes(toUpperRole(r)));
      if (!hasRole) {
        next(new ForbiddenError(`Required role missing (${normalizedAllowed.join(' or ')}).`));
        return;
      }
      next();
    };
  };

  /**
   * Authorizes users holding ALL required explicit database permission keys.
   * Privileged flag (`is_privileged = true`, e.g., CEO) NEVER bypasses explicit permission checks.
   */
  const requirePermission = (...requiredPerms: string[]) => {
    return (req: Request, _res: Response, next: NextFunction): void => {
      if (!req.userAuth) {
        next(new UnauthorizedError());
        return;
      }
      const userPerms = new Set(req.userAuth.permissions);
      const hasAll = requiredPerms.every((perm) => userPerms.has(perm));
      if (!hasAll) {
        next(new ForbiddenError(`Missing required permission(s): ${requiredPerms.join(', ')}`));
        return;
      }
      next();
    };
  };

  return {
    authenticate,
    requireRole,
    requireRoles: requireRole,
    requirePermission,
    requirePermissions: requirePermission,
  };
}

/**
 * Prevents privilege escalation during role assignment.
 * HR holds `employee.create` / `employee.update` but must NEVER assign ADMIN, CEO, or any privileged role.
 */
export function assertCanAssignRole(
  actorRoles: string[],
  targetRole: { name: string; isPrivileged: boolean },
): void {
  const upperActorRoles = actorRoles.map(toUpperRole);
  const targetUpper = toUpperRole(targetRole.name);
  const isActorAdmin = upperActorRoles.includes('ADMIN');

  if (!isActorAdmin && (targetRole.isPrivileged || targetUpper === 'ADMIN' || targetUpper === 'CEO')) {
    throw new ForbiddenError(
      `Forbidden: Role '${targetUpper}' is privileged and can only be assigned by an ADMIN.`,
    );
  }
}
