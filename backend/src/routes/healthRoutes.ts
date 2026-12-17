import { Router } from 'express';
import { checkDatabaseConnectivity, type DatabaseProbeClient } from '../config/prisma.js';

export type HealthPrismaDependency = DatabaseProbeClient;

export function createHealthRouter(prisma: HealthPrismaDependency): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const dbCheck = await checkDatabaseConnectivity(prisma);

    if (!dbCheck.connected) {
      res.status(503).json({
        success: false,
        message: 'Backend is running, but PostgreSQL database connectivity failed.',
        data: {
          service: 'Bright Grid Global Enterprise API',
          status: 'degraded',
          database: 'disconnected',
          latencyMs: dbCheck.latencyMs,
        },
        error: {
          code: 'DATABASE_UNAVAILABLE',
          details: dbCheck.error,
        },
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Backend and PostgreSQL database are healthy.',
      data: {
        service: 'Bright Grid Global Enterprise API',
        status: 'ok',
        database: 'connected',
        latencyMs: dbCheck.latencyMs,
        timestamp: new Date().toISOString(),
      },
    });
  });

  return router;
}
