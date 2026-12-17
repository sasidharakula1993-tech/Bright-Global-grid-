import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { assertCanAssignRole, type createAuthMiddleware } from '../../middleware/auth.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { writeAuditLog } from '../../services/auditService.js';
import {
  parseEmploymentStatus,
  ProvisionEmployeeSchema,
  provisionEmployeeAccount,
} from '../../services/employeeProvisioningService.js';
import type { SupabaseAuthGateway } from '../../services/supabaseAuthClient.js';
import {
  buildPaginationMeta,
  PaginationQuerySchema,
  serializeEmployeeSelfProfile,
  toLowerRole,
  UuidParamSchema,
  uuidSchema,
} from '../../utils/dto.js';
import { ForbiddenError, NotFoundError } from '../../utils/errors.js';

const AssignRoleBodySchema = z.object({
  roleId: uuidSchema,
});

const UserIdParamSchema = z.object({
  userId: uuidSchema,
});

export function createAdminRouter(
  prisma: PrismaClient,
  authMiddleware: ReturnType<typeof createAuthMiddleware>,
  supabaseGateway?: SupabaseAuthGateway | null,
): Router {
  const router = Router();
  const { authenticate, requireRole, requirePermission } = authMiddleware;

  router.use(authenticate, requireRole('ADMIN'));

  router.get('/overview', requirePermission('system.manage', 'audit.read'), async (_req, res, next) => {
    try {
      const now = new Date();
      const [
        totalUsers,
        activeUsers,
        totalEmployees,
        totalDepartments,
        totalRoles,
        totalPermissions,
        totalRolePermissions,
        activeSessions,
        recentAuditLogs,
      ] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { isActive: true, status: 'ACTIVE' } }),
        prisma.employee.count(),
        prisma.department.count(),
        prisma.role.count(),
        prisma.permission.count(),
        prisma.rolePermission.count(),
        prisma.session.count({ where: { revokedAt: null, expiresAt: { gt: now } } }),
        prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 10 }),
      ]);

      res.json({
        summaryCards: {
          totalUsers,
          activeUsers,
          totalEmployees,
          totalDepartments,
          totalRoles,
          totalPermissions,
          totalRolePermissions,
          activeSessions,
        },
        recentAuditLogs,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/users', requirePermission('employee.read'), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query as unknown as z.infer<typeof PaginationQuerySchema>;
      const [total, users] = await Promise.all([
        prisma.user.count(),
        prisma.user.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            email: true,
            role: true,
            isActive: true,
            status: true,
            mfaEnabled: true,
            lastLoginAt: true,
            createdAt: true,
            employee: {
              select: {
                id: true,
                employeeCode: true,
                fullName: true,
                designation: true,
                department: { select: { id: true, name: true } },
              },
            },
            userRoles: {
              select: {
                role: { select: { id: true, name: true, isPrivileged: true } },
              },
            },
          },
        }),
      ]);

      res.json({
        users: users.map((u) => ({
          id: u.id,
          email: u.email,
          primary_role: u.role,
          is_active: u.isActive,
          status: u.status,
          mfa_enabled: u.mfaEnabled,
          last_login_at: u.lastLoginAt?.toISOString() ?? null,
          employee: u.employee,
          roles: u.userRoles.map((ur) => ur.role),
        })),
        pagination: buildPaginationMeta(total, page, limit),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/roles', requirePermission('role.assign'), async (_req, res, next) => {
    try {
      const [roles, permissions] = await Promise.all([
        prisma.role.findMany({
          orderBy: { name: 'asc' },
          include: {
            _count: { select: { userRoles: true } },
            rolePermissions: { include: { permission: { select: { id: true, permissionKey: true, module: true } } } },
          },
        }),
        prisma.permission.findMany({ orderBy: { permissionKey: 'asc' } }),
      ]);
      res.json({ roles, permissions });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/users/:userId/roles',
    requirePermission('role.assign'),
    validateParams(UserIdParamSchema),
    validateBody(AssignRoleBodySchema),
    async (req, res, next) => {
      try {
        const { userId } = req.params as z.infer<typeof UserIdParamSchema>;
        const { roleId } = req.body as z.infer<typeof AssignRoleBodySchema>;

        const [targetUser, targetRole] = await Promise.all([
          prisma.user.findUnique({ where: { id: userId }, select: { id: true } }),
          prisma.role.findUnique({ where: { id: roleId }, select: { id: true, name: true, isPrivileged: true } }),
        ]);
        if (!targetUser) throw new NotFoundError('User account not found.');
        if (!targetRole) throw new NotFoundError('Role definition not found.');

        assertCanAssignRole(req.userAuth!.roles, targetRole);

        await prisma.$transaction(async (tx) => {
          await tx.userRole.upsert({
            where: { userId_roleId: { userId, roleId } },
            create: { userId, roleId, assignedBy: req.userAuth!.userId },
            update: { assignedBy: req.userAuth!.userId },
          });
          await tx.user.update({
            where: { id: userId },
            data: { role: toLowerRole(targetRole.name) },
          });
          await writeAuditLog(tx as unknown as PrismaClient, {
            userId: req.userAuth!.userId,
            employeeId: req.userAuth!.employeeId,
            action: 'ADMIN_ROLE_ASSIGNED',
            entityType: 'user_role',
            entityId: userId,
            details: { roleId, roleName: targetRole.name },
            ipAddress: req.ip,
          });
        });

        res.json({ ok: true, assignedRole: targetRole.name });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/audit-logs', requirePermission('audit.read'), validateQuery(PaginationQuerySchema), async (req, res, next) => {
    try {
      const { page, limit } = req.query as unknown as z.infer<typeof PaginationQuerySchema>;
      const [total, logs] = await Promise.all([
        prisma.auditLog.count(),
        prisma.auditLog.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: 'desc' },
        }),
      ]);
      res.json({
        auditLogs: logs,
        pagination: buildPaginationMeta(total, page, limit),
      });
    } catch (err) {
      next(err);
    }
  });

  // Admin view of Supabase Auth identity linkage & confirmation status (no secrets exposed)
  router.get('/auth-users', requirePermission('employee.read', 'audit.read'), async (_req, res, next) => {
    try {
      const [dbUsers, sbUsers] = await Promise.all([
        prisma.user.findMany({
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            email: true,
            supabaseAuthUserId: true,
            authProvider: true,
            emailConfirmedAt: true,
            role: true,
            isActive: true,
            status: true,
            lastLoginAt: true,
            employee: { select: { id: true, employeeCode: true, fullName: true } },
            userRoles: { select: { role: { select: { name: true } } } },
          },
        }),
        supabaseGateway ? supabaseGateway.listUsers(1, 500).catch(() => []) : Promise.resolve([]),
      ]);

      const sbById = new Map(sbUsers.map((u) => [u.id, u]));
      const sbByEmail = new Map(sbUsers.map((u) => [u.email, u]));

      const identities = dbUsers.map((u) => {
        const linked = (u.supabaseAuthUserId ? sbById.get(u.supabaseAuthUserId) : undefined) ?? sbByEmail.get(u.email.toLowerCase());
        const confirmedAt = linked?.emailConfirmedAt ?? (u.emailConfirmedAt ? u.emailConfirmedAt.toISOString() : null);
        return {
          companyUserId: u.id,
          supabaseAuthUserId: u.supabaseAuthUserId ?? linked?.id ?? null,
          email: u.email,
          provider: linked?.provider ?? u.authProvider ?? 'email',
          confirmationStatus: confirmedAt ? 'Confirmed' : 'Pending',
          emailConfirmedAt: confirmedAt,
          accountStatus: u.status,
          isActive: u.isActive,
          assignedRole: u.userRoles[0]?.role.name ?? u.role,
          employeeCode: u.employee?.employeeCode ?? null,
          fullName: u.employee?.fullName ?? null,
          lastSignInAt: linked?.lastSignInAt ?? (u.lastLoginAt ? u.lastLoginAt.toISOString() : null),
          isLinked: Boolean(u.supabaseAuthUserId),
        };
      });

      res.json({ users: identities, supabaseConnected: Boolean(supabaseGateway) });
    } catch (err) {
      next(err);
    }
  });

  // Phase 2C: Admin Employee Provisioning, Status Governance & Deactivation (never physically deletes)
  router.post('/employees', requirePermission('employee.create', 'role.assign'), validateBody(ProvisionEmployeeSchema), async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof ProvisionEmployeeSchema>;
      const provisioned = await provisionEmployeeAccount(prisma, req.userAuth!, body, req.ip || '127.0.0.1', {
        supabaseGateway,
      });
      res.status(201).json(provisioned);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/employees/:id/status', requirePermission('employee.update'), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const nextStatus = parseEmploymentStatus(String(req.body?.employmentStatus ?? ''));
      const existing = await prisma.employee.findUnique({ where: { id }, select: { id: true, employmentStatus: true } });
      if (!existing) throw new NotFoundError('Employee not found.');

      const updated = await prisma.$transaction(async (tx) => {
        const emp = await tx.employee.update({
          where: { id },
          data: { employmentStatus: nextStatus },
          include: { department: { select: { name: true, code: true } } },
        });
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: req.userAuth!.employeeId,
          action: 'ADMIN_EMPLOYEE_STATUS_UPDATED',
          entityType: 'employee',
          entityId: id,
          details: { from: existing.employmentStatus, to: nextStatus },
          ipAddress: req.ip,
        });
        return emp;
      });
      res.json({ employee: serializeEmployeeSelfProfile(updated) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/employees/:id/deactivate', requirePermission('employee.deactivate'), validateParams(UuidParamSchema), async (req, res, next) => {
    try {
      const { id } = req.params as z.infer<typeof UuidParamSchema>;
      const reason = String(req.body?.reason ?? 'Administrative Deactivation').trim();
      const existing = await prisma.employee.findUnique({
        where: { id },
        select: { id: true, userId: true, user: { select: { supabaseAuthUserId: true } } },
      });
      if (!existing) throw new NotFoundError('Employee not found.');
      if (id === req.userAuth?.employeeId || existing.userId === req.userAuth?.userId) {
        throw new ForbiddenError('Self-deactivation of the currently authenticated administrator account is prohibited.');
      }

      await prisma.$transaction(async (tx) => {
        await tx.employee.update({ where: { id }, data: { employmentStatus: 'TERMINATED' } });
        await tx.user.update({ where: { id: existing.userId }, data: { isActive: false, status: 'DEACTIVATED' } });
        await tx.session.updateMany({ where: { userId: existing.userId, revokedAt: null }, data: { revokedAt: new Date() } });
        await writeAuditLog(tx as unknown as PrismaClient, {
          userId: req.userAuth!.userId,
          employeeId: req.userAuth!.employeeId,
          action: 'ADMIN_EMPLOYEE_DEACTIVATED',
          entityType: 'employee',
          entityId: id,
          details: { userId: existing.userId, reason, supabaseBanned: Boolean(existing.user?.supabaseAuthUserId && supabaseGateway) },
          ipAddress: req.ip,
        });
      });
      if (existing.user?.supabaseAuthUserId && supabaseGateway) {
        await supabaseGateway.banUser(existing.user.supabaseAuthUserId).catch(() => {});
      }
      res.json({ ok: true, deactivated: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
