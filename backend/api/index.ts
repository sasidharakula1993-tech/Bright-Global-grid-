import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import { loadEnv } from '../src/config/env.js';
import { getPrismaClient } from '../src/config/prisma.js';
import { createApp } from '../src/app.js';
import { sanitizeLogText } from '../src/middleware/requestLogger.js';

type ExpressRequestHandler = (req: Request, res: Response) => unknown;

let cachedHandler: ExpressRequestHandler | null = null;

/**
 * Lazily initializes and caches the Express application for Vercel Fluid Compute.
 * Avoids eager env validation at static build time and does not bind a TCP port.
 */
export function getServerlessApp(): ExpressRequestHandler {
  if (!cachedHandler) {
    const env = loadEnv();
    const prisma = getPrismaClient();
    cachedHandler = createApp({ env, prisma }) as unknown as ExpressRequestHandler;
  }
  return cachedHandler;
}

export default function handler(req: Request, res: Response) {
  try {
    const app = getServerlessApp();
    return app(req, res);
  } catch (err) {
    const requestId = crypto.randomUUID();
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'error',
        service: 'bright-grid-global-api',
        requestId,
        errorCategory: 'SERVERLESS_STARTUP_FAILURE',
        message: sanitizeLogText(err),
      }),
    );
    res.status(503).json({
      success: false,
      message: 'Backend service failed to initialize. Please retry or contact IT support.',
      requestId,
      error: { code: 'SERVICE_UNAVAILABLE' },
    });
    return undefined;
  }
}
