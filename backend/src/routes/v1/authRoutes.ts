import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { AppEnv } from '../../config/env.js';
import type { createAuthMiddleware } from '../../middleware/auth.js';
import { createAuthRateLimiter } from '../../middleware/rateLimiters.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { createAuthService, type AuthServicePrisma } from '../../services/authService.js';
import type { SupabaseAuthGateway } from '../../services/supabaseAuthClient.js';
import { serializeAuthUser, SessionIdParamSchema, toLowerRole } from '../../utils/dto.js';

const VALID_REQUESTED_ROLES = new Set([
  'employee',
  'team_leader',
  'hr',
  'manager',
  'finance',
  'pdo',
  'ceo',
  'admin',
]);

const LoginBodySchema = z.object({
  email: z.string().trim().email('A valid email address is required.'),
  password: z.string().min(1, 'Password is required.'),
  rememberMe: z.boolean().optional().default(false),
  requestedRole: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || VALID_REQUESTED_ROLES.has(toLowerRole(val)), {
      message: 'Invalid requested login role.',
    }),
});

const ForgotPasswordBodySchema = z.object({
  email: z.string().trim().email('Please provide a valid email address.'),
});

const ChangePasswordBodySchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
});

export interface CreateAuthRouterDeps {
  env: AppEnv;
  prisma: AuthServicePrisma;
  authMiddleware: ReturnType<typeof createAuthMiddleware>;
  authRateLimiter?: RequestHandler;
  supabaseGateway?: SupabaseAuthGateway | null;
}

export function createAuthRouter({
  env,
  prisma,
  authMiddleware,
  authRateLimiter,
  supabaseGateway,
}: CreateAuthRouterDeps): Router {
  const router = Router();
  const authService = createAuthService(prisma, {
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN,
    authProvider: env.AUTH_PROVIDER,
    supabaseGateway,
    passwordResetRedirectUrl: env.PASSWORD_RESET_REDIRECT_URL || undefined,
  });
  const loginLimiter = authRateLimiter ?? createAuthRateLimiter();

  router.post('/login', loginLimiter, validateBody(LoginBodySchema), async (req, res, next) => {
    try {
      const { email, password, rememberMe, requestedRole } = req.body as z.infer<typeof LoginBodySchema>;
      const outcome = await authService.login({
        email,
        password,
        rememberMe,
        requestedRole,
        ipAddress: req.ip || '127.0.0.1',
        userAgent: String(req.headers['user-agent'] ?? 'Unknown Browser'),
      });

      if (outcome.status === 'role_mismatch') {
        res.status(403).json({
          success: false,
          assignedRole: outcome.assignedRole,
          message: outcome.message,
        });
        return;
      }

      res.cookie(env.COOKIE_NAME, outcome.token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.COOKIE_SECURE,
        path: '/',
        maxAge: outcome.ttlMs,
      });

      res.status(200).json({
        user: outcome.user,
        message: outcome.message,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', authMiddleware.authenticate, (req, res) => {
    const auth = req.userAuth!;
    res.status(200).json({
      user: serializeAuthUser(auth, true),
    });
  });

  router.post('/logout', async (req, res, next) => {
    try {
      const rawToken = req.cookies?.[env.COOKIE_NAME];
      await authService.logout(typeof rawToken === 'string' ? rawToken : undefined, req.ip || '127.0.0.1');
      res.clearCookie(env.COOKIE_NAME, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.COOKIE_SECURE,
        path: '/',
      });
      res.status(200).json({ message: 'Signed out cleanly.' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/forgot-password', loginLimiter, validateBody(ForgotPasswordBodySchema), async (req, res, next) => {
    try {
      const { email } = req.body as z.infer<typeof ForgotPasswordBodySchema>;
      await authService.requestPasswordReset(email, req.ip || '127.0.0.1');
      res.status(200).json({
        message:
          'If an active Bright Grid Global account matches that email, password recovery instructions have been queued.',
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/change-password',
    authMiddleware.authenticate,
    validateBody(ChangePasswordBodySchema),
    async (req, res, next) => {
      try {
        const { currentPassword, newPassword } = req.body as z.infer<typeof ChangePasswordBodySchema>;
        await authService.changePassword(req.userAuth!, currentPassword, newPassword, req.ip || '127.0.0.1');
        res.status(200).json({ message: 'Password updated successfully.' });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/sessions', authMiddleware.authenticate, async (req, res, next) => {
    try {
      const data = await authService.getSessions(req.userAuth!.userId, req.userAuth!.sessionId);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/sessions/:sessionId/revoke',
    authMiddleware.authenticate,
    validateParams(SessionIdParamSchema),
    async (req, res, next) => {
      try {
        const { sessionId } = req.params as z.infer<typeof SessionIdParamSchema>;
        await authService.revokeSession(
          req.userAuth!.userId,
          req.userAuth!.employeeId,
          sessionId,
          req.ip || '127.0.0.1',
        );
        res.status(200).json({ message: 'Session revoked successfully.' });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
