import type { Request, Response } from 'express';
import { loadEnv } from '../src/config/env.js';
import { getPrismaClient } from '../src/config/prisma.js';
import { createApp } from '../src/app.js';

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
  const app = getServerlessApp();
  return app(req, res);
}
