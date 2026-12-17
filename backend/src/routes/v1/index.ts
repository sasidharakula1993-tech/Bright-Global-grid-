import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { AppEnv } from '../../config/env.js';
import { createAuthMiddleware } from '../../middleware/auth.js';
import type { AuthServicePrisma } from '../../services/authService.js';
import { createSupabaseAuthGateway, type SupabaseAuthGateway } from '../../services/supabaseAuthClient.js';
import { createHealthRouter, type HealthPrismaDependency } from '../healthRoutes.js';
import { createAdminRouter } from './adminRoutes.js';
import { createAuthRouter } from './authRoutes.js';
import { createCeoRouter } from './ceoRoutes.js';
import { createEmployeeRouter } from './employeeRoutes.js';
import { createFinanceRouter } from './financeRoutes.js';
import { createHrRouter } from './hrRoutes.js';
import { createManagerRouter } from './managerRoutes.js';
import { createPdoRouter } from './pdoRoutes.js';
import { createTeamLeaderRouter } from './teamLeaderRoutes.js';

export type V1PrismaDependency = HealthPrismaDependency & Partial<AuthServicePrisma>;

export interface CreateV1RouterDeps {
  prisma: V1PrismaDependency;
  env?: AppEnv;
  authRateLimiter?: RequestHandler;
  supabaseGateway?: SupabaseAuthGateway | null;
}

function hasAuthDelegates(prisma: V1PrismaDependency): prisma is HealthPrismaDependency & AuthServicePrisma {
  return Boolean(prisma.session && prisma.user && prisma.loginHistory && prisma.auditLog && prisma.$transaction);
}

function hasFullDashboardPrisma(prisma: V1PrismaDependency): prisma is PrismaClient {
  const p = prisma as unknown as Record<string, unknown>;
  return Boolean(hasAuthDelegates(prisma) && p.employee && p.department && p.project && p.task);
}

export function createV1Router(depsOrPrisma: CreateV1RouterDeps | V1PrismaDependency): Router {
  const router = Router();
  const deps: CreateV1RouterDeps =
    'prisma' in depsOrPrisma ? depsOrPrisma : { prisma: depsOrPrisma };

  router.use('/health', createHealthRouter(deps.prisma));

  if (deps.env && hasAuthDelegates(deps.prisma)) {
    const allowedOrigins = deps.env.CORS_ORIGIN.split(',')
      .map((o) => o.trim())
      .filter(Boolean);

    const supabaseGateway =
      deps.supabaseGateway !== undefined ? deps.supabaseGateway : createSupabaseAuthGateway(deps.env);

    const authMiddleware = createAuthMiddleware({
      jwtSecret: deps.env.JWT_SECRET,
      cookieName: deps.env.COOKIE_NAME,
      allowedOrigins,
      prisma: deps.prisma,
      supabaseGateway,
    });

    router.use(
      '/auth',
      createAuthRouter({
        env: deps.env,
        prisma: deps.prisma,
        authMiddleware,
        authRateLimiter: deps.authRateLimiter,
        supabaseGateway,
      }),
    );

    if (hasFullDashboardPrisma(deps.prisma)) {
      router.use('/ceo', createCeoRouter(deps.prisma, authMiddleware));
      router.use('/hr', createHrRouter(deps.prisma, authMiddleware, supabaseGateway));
      router.use('/finance', createFinanceRouter(deps.prisma, authMiddleware));
      router.use('/pdo', createPdoRouter(deps.prisma, authMiddleware));
      router.use('/manager', createManagerRouter(deps.prisma, authMiddleware));
      router.use('/team-leader', createTeamLeaderRouter(deps.prisma, authMiddleware));
      router.use('/employee', createEmployeeRouter(deps.prisma, authMiddleware));
      router.use('/admin', createAdminRouter(deps.prisma, authMiddleware, supabaseGateway));
    }
  }

  return router;
}
