import crypto from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import jwt, { type SignOptions } from 'jsonwebtoken';
import {
  hashJwtToken,
  loadUserRbacFromGraph,
  type AuthenticatedUserContext,
  type AuthMiddlewarePrisma,
} from '../middleware/auth.js';
import {
  serializeAuthUser,
  serializeLoginHistoryRow,
  serializeSessionRow,
  toLowerRole,
  toUpperRole,
  type AuthUserDto,
} from '../utils/dto.js';
import { ForbiddenError, NotFoundError, UnauthorizedError } from '../utils/errors.js';
import { hashPasswordArgon2id, verifyAndUpgradePassword } from '../utils/password.js';
import type { SupabaseAuthGateway } from './supabaseAuthClient.js';

export interface AuthServiceUserRecord {
  id: string;
  email: string;
  supabaseAuthUserId?: string | null;
  passwordHash: string | null;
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
}

export interface CustomAuthServicePrisma {
  user: {
    findFirst(args: Record<string, any>): Promise<AuthServiceUserRecord | null>;
    findUnique(args: Record<string, any>): Promise<{
      id: string;
      supabaseAuthUserId?: string | null;
      passwordHash: string | null;
      mfaEnabled: boolean;
    } | null>;
    update(args: Record<string, any>): Promise<unknown>;
  };
  session: {
    findUnique(args: Record<string, any>): Promise<any>;
    create(args: Record<string, any>): Promise<unknown>;
    findMany(args: Record<string, any>): Promise<
      Array<{
        id: string;
        userAgent: string;
        ipAddress: string;
        expiresAt: Date;
        revokedAt: Date | null;
        createdAt: Date;
      }>
    >;
    updateMany(args: Record<string, any>): Promise<{ count: number }>;
  };
  loginHistory: {
    create(args: Record<string, any>): Promise<unknown>;
    findMany(args: Record<string, any>): Promise<
      Array<{
        id: string;
        status: string;
        ipAddress: string;
        userAgent: string;
        createdAt: Date;
      }>
    >;
  };
  auditLog: {
    create(args: Record<string, any>): Promise<unknown>;
  };
  $transaction<T>(fn: (tx: CustomAuthServicePrisma) => Promise<T>): Promise<T>;
}

export type AuthServicePrisma = PrismaClient | CustomAuthServicePrisma;

export interface AuthServiceConfig {
  jwtSecret: string;
  jwtExpiresIn: string;
  authProvider?: 'hybrid' | 'supabase' | 'local';
  supabaseGateway?: SupabaseAuthGateway | null;
  passwordResetRedirectUrl?: string;
}

export type LoginOutcome =
  | {
      status: 'authenticated';
      token: string;
      ttlMs: number;
      user: AuthUserDto;
      message: string;
    }
  | {
      status: 'role_mismatch';
      assignedRole: string;
      message: string;
    };

export function createAuthService(prismaClient: AuthServicePrisma, config: AuthServiceConfig) {
  const prisma = prismaClient as CustomAuthServicePrisma;
  const writeAudit = async (
    client: CustomAuthServicePrisma,
    params: {
      userId: string | null;
      employeeId: string | null;
      action: string;
      entityType: string;
      entityId: string;
      details: Record<string, unknown>;
      ipAddress: string;
    },
  ) => {
    await client.auditLog.create({
      data: {
        userId: params.userId,
        actorUserId: params.userId,
        employeeId: params.employeeId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        details: params.details,
        detailsJson: params.details,
        ipAddress: params.ipAddress,
      },
    });
  };

  const login = async (input: {
    email: string;
    password: string;
    rememberMe?: boolean;
    requestedRole?: string;
    ipAddress: string;
    userAgent: string;
  }): Promise<LoginOutcome> => {
    const email = input.email.trim().toLowerCase();
    const userAgent = input.userAgent.slice(0, 250);

    const user = await prisma.user.findFirst({
      where: {
        email: {
          equals: email,
          mode: 'insensitive',
        },
      },
      select: {
        id: true,
        email: true,
        supabaseAuthUserId: true,
        passwordHash: true,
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
    });

    const useSupabaseAuth =
      Boolean(user) &&
      config.authProvider !== 'local' &&
      Boolean(config.supabaseGateway) &&
      (Boolean(user?.supabaseAuthUserId) || config.authProvider === 'supabase');

    const isPendingInvitationEligible = Boolean(
      user && user.isActive && user.status === 'PENDING_INVITATION' && useSupabaseAuth,
    );

    if (!user || !user.isActive || (user.status !== 'ACTIVE' && !isPendingInvitationEligible)) {
      await prisma.loginHistory.create({
        data: {
          userId: user?.id ?? null,
          email,
          status: user ? 'FAILED_INACTIVE_ACCOUNT' : 'FAILED_INVALID_CREDENTIALS',
          ipAddress: input.ipAddress,
          userAgent,
        },
      });
      throw new UnauthorizedError('Invalid email address or password.');
    }

    let upgradedArgonHash: string | undefined;
    let shouldUpgradeArgon = false;
    let activatedConfirmedAt: Date | null = null;

    if (useSupabaseAuth && config.supabaseGateway) {
      const sbOutcome = await config.supabaseGateway.signInWithPassword(email, input.password);
      const identityMismatch =
        Boolean(user.supabaseAuthUserId) && sbOutcome.user?.id !== user.supabaseAuthUserId;
      const unconfirmedPending = isPendingInvitationEligible && !sbOutcome.user?.emailConfirmedAt;
      if (!sbOutcome.user || identityMismatch || unconfirmedPending) {
        await prisma.loginHistory.create({
          data: {
            userId: user.id,
            email,
            status: unconfirmedPending ? 'FAILED_UNCONFIRMED_INVITATION' : 'FAILED_INVALID_CREDENTIALS',
            ipAddress: input.ipAddress,
            userAgent,
          },
        });
        throw new UnauthorizedError(
          unconfirmedPending
            ? 'Please accept your Supabase email invitation and confirm your address before signing in.'
            : 'Invalid email address or password.',
        );
      }
      if (isPendingInvitationEligible && sbOutcome.user.emailConfirmedAt) {
        activatedConfirmedAt = new Date(sbOutcome.user.emailConfirmedAt);
      }
    } else {
      const pwOutcome = await verifyAndUpgradePassword(input.password, user.passwordHash);
      if (!pwOutcome.valid) {
        await prisma.loginHistory.create({
          data: {
            userId: user.id,
            email,
            status: 'FAILED_INVALID_CREDENTIALS',
            ipAddress: input.ipAddress,
            userAgent,
          },
        });
        throw new UnauthorizedError('Invalid email address or password.');
      }
      shouldUpgradeArgon = pwOutcome.needsUpgradeToArgon2id;
      upgradedArgonHash = pwOutcome.upgradedHash;
    }

    const rbac = loadUserRbacFromGraph(user);
    if (rbac.roles.length === 0) {
      throw new ForbiddenError('Access denied: no active RBAC role is assigned to this account.');
    }

    if (input.requestedRole) {
      const requestedUpper = toUpperRole(input.requestedRole);
      if (!rbac.roles.includes(requestedUpper)) {
        await prisma.loginHistory.create({
          data: {
            userId: user.id,
            email,
            status: 'BLOCKED_ROLE_MISMATCH',
            ipAddress: input.ipAddress,
            userAgent,
          },
        });
        return {
          status: 'role_mismatch',
          assignedRole: rbac.assignedRole,
          message: `Access denied: your account is verified for the ${toUpperRole(rbac.assignedRole)} portal, not ${requestedUpper}.`,
        };
      }
    }

    const rememberMe = Boolean(input.rememberMe);
    const ttlMs = rememberMe ? 7 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
    const sessionId = crypto.randomUUID();
    const expiresIn: SignOptions['expiresIn'] = rememberMe ? '7d' : (config.jwtExpiresIn as SignOptions['expiresIn']);
    const token = jwt.sign(
      {
        sub: user.id,
        sessionId,
        email: user.email,
      },
      config.jwtSecret,
      { expiresIn },
    );
    const tokenHash = hashJwtToken(token);
    const expiresAt = new Date(Date.now() + ttlMs);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: now,
          ...(activatedConfirmedAt ? { status: 'ACTIVE', emailConfirmedAt: activatedConfirmedAt } : {}),
          ...(shouldUpgradeArgon && upgradedArgonHash ? { passwordHash: upgradedArgonHash } : {}),
        },
      });

      await tx.session.create({
        data: {
          id: sessionId,
          userId: user.id,
          tokenHash,
          userAgent,
          ipAddress: input.ipAddress,
          expiresAt,
        },
      });

      await tx.loginHistory.create({
        data: {
          userId: user.id,
          email,
          status: 'SUCCESS',
          ipAddress: input.ipAddress,
          userAgent,
        },
      });

      await writeAudit(tx, {
        userId: user.id,
        employeeId: user.employee?.id ?? null,
        action: 'LOGIN_SUCCESS',
        entityType: 'session',
        entityId: sessionId,
        details: {
          role: toLowerRole(rbac.assignedRole),
          rememberMe,
          upgradedToArgon2id: shouldUpgradeArgon,
          authProvider: useSupabaseAuth ? 'supabase' : 'local',
        },
        ipAddress: input.ipAddress,
      });
    });

    const userDto = serializeAuthUser({
      userId: user.id,
      employeeId: user.employee?.id ?? null,
      employeeCode: user.employee?.employeeCode ?? null,
      fullName: user.employee?.fullName ?? user.email,
      email: user.email,
      assignedRole: rbac.assignedRole,
    });

    return {
      status: 'authenticated',
      token,
      ttlMs,
      user: userDto,
      message: `Authenticated as ${userDto.name}.`,
    };
  };

  const logout = async (rawToken: string | undefined, ipAddress: string): Promise<void> => {
    if (!rawToken) return;
    const tokenHash = hashJwtToken(rawToken);
    await prisma.$transaction(async (tx) => {
      const existing = await tx.session.findUnique({
        where: { tokenHash },
        select: { id: true, userId: true, revokedAt: true },
      });
      await tx.session.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (existing && !existing.revokedAt) {
        await writeAudit(tx, {
          userId: existing.userId,
          employeeId: null,
          action: 'LOGOUT',
          entityType: 'session',
          entityId: existing.id,
          details: {},
          ipAddress,
        });
      }
    });
  };

  const getSessions = async (userId: string, currentSessionId: string) => {
    const [sessions, history, userRow] = await Promise.all([
      prisma.session.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          userAgent: true,
          ipAddress: true,
          expiresAt: true,
          revokedAt: true,
          createdAt: true,
        },
      }),
      prisma.loginHistory.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          status: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true,
        },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { mfaEnabled: true },
      }),
    ]);

    return {
      currentSessionId,
      mfaEnabled: Boolean(userRow?.mfaEnabled),
      sessions: sessions.map((s) => serializeSessionRow(s, currentSessionId)),
      loginHistory: history.map(serializeLoginHistoryRow),
    };
  };

  const revokeSession = async (
    userId: string,
    employeeId: string | null,
    targetSessionId: string,
    ipAddress: string,
  ) => {
    const res = await prisma.$transaction(async (tx) => {
      const updated = await tx.session.updateMany({
        where: {
          id: targetSessionId,
          userId,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });

      if (updated.count === 0) {
        throw new NotFoundError('Session not found or already revoked.');
      }

      await writeAudit(tx, {
        userId,
        employeeId,
        action: 'SESSION_REVOKED',
        entityType: 'session',
        entityId: targetSessionId,
        details: {},
        ipAddress,
      });

      return updated;
    });

    return res;
  };

  const changePassword = async (
    auth: AuthenticatedUserContext,
    currentPassword: string,
    newPassword: string,
    ipAddress: string,
  ) => {
    const user = await prisma.user.findUnique({
      where: { id: auth.userId },
      select: { id: true, supabaseAuthUserId: true, passwordHash: true, mfaEnabled: true },
    });

    if (!user) {
      throw new UnauthorizedError('Account not found.');
    }

    if (config.authProvider !== 'local' && config.supabaseGateway && user.supabaseAuthUserId) {
      const sbCheck = await config.supabaseGateway.signInWithPassword(auth.email, currentPassword);
      if (!sbCheck.user || sbCheck.user.id !== user.supabaseAuthUserId) {
        throw new UnauthorizedError('Current password is incorrect.');
      }
      await config.supabaseGateway.updateUserPassword(user.supabaseAuthUserId, newPassword);
    } else {
      const pwCheck = await verifyAndUpgradePassword(currentPassword, user.passwordHash);
      if (!pwCheck.valid) {
        throw new UnauthorizedError('Current password is incorrect.');
      }
    }

    const nextHash = await hashPasswordArgon2id(newPassword);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: auth.userId },
        data: { passwordHash: user.supabaseAuthUserId ? null : nextHash },
      });

      // Revoke all other sessions when credentials change
      await tx.session.updateMany({
        where: {
          userId: auth.userId,
          id: { not: auth.sessionId },
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });

      await writeAudit(tx, {
        userId: auth.userId,
        employeeId: auth.employeeId,
        action: 'PASSWORD_CHANGED',
        entityType: 'user',
        entityId: auth.userId,
        details: { revokedOtherSessions: true },
        ipAddress,
      });
    });
  };

  const requestPasswordReset = async (email: string, ipAddress: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    let dispatchMode = 'audit_only';
    if (config.authProvider !== 'local' && config.supabaseGateway) {
      try {
        await config.supabaseGateway.resetPasswordForEmail(normalizedEmail, config.passwordResetRedirectUrl || undefined);
        dispatchMode = 'supabase_auth';
      } catch {
        dispatchMode = 'supabase_auth_suppressed';
      }
    }
    await writeAudit(prisma, {
      userId: null,
      employeeId: null,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'user',
      entityId: normalizedEmail,
      details: { dispatchMode },
      ipAddress,
    });
  };

  return {
    login,
    logout,
    getSessions,
    revokeSession,
    changePassword,
    requestPasswordReset,
  };
}
