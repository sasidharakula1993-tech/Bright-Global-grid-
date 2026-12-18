import { Router } from 'express';
import { checkDatabaseConnectivity, type DatabaseProbeClient } from '../config/prisma.js';
import { getDiagnosticsSnapshot } from '../middleware/requestLogger.js';

export type HealthPrismaDependency = DatabaseProbeClient;

export function createHealthRouter(prisma: HealthPrismaDependency): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const dbCheck = await checkDatabaseConnectivity(prisma);
    const metrics = getDiagnosticsSnapshot();

    if (!dbCheck.connected) {
      res.status(503).json({
        success: false,
        message: 'Backend is running, but PostgreSQL database connectivity failed.',
        requestId: req.requestId,
        data: {
          service: 'Bright Grid Global Enterprise API',
          status: 'degraded',
          database: 'disconnected',
          latencyMs: dbCheck.latencyMs,
          uptimeSeconds: metrics.uptimeSeconds,
          metrics: {
            totalRequests: metrics.totalRequests,
            serverErrors5xx: metrics.serverErrors5xx,
            dbUnavailable503: metrics.dbUnavailable503,
            slowRequests: metrics.slowRequests,
          },
        },
        error: {
          code: 'DATABASE_UNAVAILABLE',
          details: 'PostgreSQL health probe failed',
        },
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Backend and PostgreSQL database are healthy.',
      requestId: req.requestId,
      data: {
        service: 'Bright Grid Global Enterprise API',
        status: 'ok',
        database: 'connected',
        latencyMs: dbCheck.latencyMs,
        uptimeSeconds: metrics.uptimeSeconds,
        metrics: {
          totalRequests: metrics.totalRequests,
          serverErrors5xx: metrics.serverErrors5xx,
          dbUnavailable503: metrics.dbUnavailable503,
          slowRequests: metrics.slowRequests,
        },
        timestamp: new Date().toISOString(),
      },
    });
  });

  return router;
}
