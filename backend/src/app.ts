import express, { type Express, type RequestHandler } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import type { AppEnv } from './config/env.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createV1Router, type V1PrismaDependency } from './routes/v1/index.js';
import type { SupabaseAuthGateway } from './services/supabaseAuthClient.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestContextMiddleware } from './middleware/requestLogger.js';
import { isAllowedOrigin } from './utils/dto.js';
import { ForbiddenError, NotFoundError } from './utils/errors.js';

export interface CreateAppDeps {
  env: AppEnv;
  prisma: V1PrismaDependency;
  authRateLimiter?: RequestHandler;
  supabaseGateway?: SupabaseAuthGateway | null;
}

export function createApp({ env, prisma, authRateLimiter, supabaseGateway }: CreateAppDeps): Express {
  const app = express();
  const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(requestContextMiddleware);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (isAllowedOrigin(origin, allowedOrigins)) {
          callback(null, true);
          return;
        }
        callback(new ForbiddenError(`CORS policy denied origin: ${origin}`));
      },
      credentials: true,
    }),
  );
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 300,
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) => req.path === '/api/health' || req.path === '/api/v1/health',
      message: {
        success: false,
        message: 'Too many requests, please retry later.',
        error: { code: 'RATE_LIMITED' },
      },
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const apiRouter = createV1Router({ prisma, env, authRateLimiter, supabaseGateway });

  // Mount both /api/* (existing frontend compatibility) and /api/v1/* (versioned API)
  app.use('/api/health', createHealthRouter(prisma));
  app.use('/api/v1', apiRouter);
  app.use('/api', apiRouter);

  app.use((req, _res, next) => {
    next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));
  });

  app.use(errorHandler);

  return app;
}
