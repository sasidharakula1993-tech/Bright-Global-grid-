import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';

interface PrismaLikeError {
  code?: string;
  meta?: unknown;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      error: {
        code: err.code,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(422).json({
      success: false,
      message: 'Validation failed',
      error: {
        code: 'VALIDATION_ERROR',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    });
    return;
  }

  const prismaCode = (err as PrismaLikeError | null)?.code;
  if (prismaCode === 'P2002') {
    res.status(409).json({
      success: false,
      message: 'A record with this unique field already exists',
      error: { code: 'UNIQUE_CONSTRAINT_VIOLATION' },
    });
    return;
  }
  if (prismaCode === 'P2025') {
    res.status(404).json({
      success: false,
      message: 'Requested record was not found',
      error: { code: 'RECORD_NOT_FOUND' },
    });
    return;
  }
  if (prismaCode === 'P2003') {
    res.status(400).json({
      success: false,
      message: 'Invalid relational reference supplied',
      error: { code: 'FOREIGN_KEY_VIOLATION' },
    });
    return;
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error('[Bright Grid Global API Error]', err);
  }

  res.status(500).json({
    success: false,
    message: 'Internal server error',
    error: { code: 'INTERNAL_SERVER_ERROR' },
  });
}
