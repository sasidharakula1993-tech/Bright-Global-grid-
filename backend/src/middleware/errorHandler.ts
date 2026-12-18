import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { isTransientDatabaseError } from '../config/prisma.js';
import { AppError } from '../utils/errors.js';
import {
  emitStructuredErrorLog,
  recordDiagnosticError,
  sanitizeLogText,
} from './requestLogger.js';

interface PrismaOrHttpError {
  code?: string;
  type?: string;
  status?: number;
  statusCode?: number;
  meta?: unknown;
  message?: string;
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = req.requestId ?? 'unknown';

  if (err instanceof AppError) {
    recordDiagnosticError(err.code, err.statusCode);
    if (err.statusCode >= 500) {
      emitStructuredErrorLog({
        requestId,
        method: req.method,
        path: req.path,
        statusCode: err.statusCode,
        errorCategory: err.code,
        message: err.message,
      });
    }
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      requestId,
      error: {
        code: err.code,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    recordDiagnosticError('VALIDATION_ERROR', 422);
    res.status(422).json({
      success: false,
      message: 'Validation failed',
      requestId,
      error: {
        code: 'VALIDATION_ERROR',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    });
    return;
  }

  const candidate = (err && typeof err === 'object' ? err : {}) as PrismaOrHttpError;

  // Express body-parser or Vercel Node runtime malformed JSON / oversized payload
  if (
    candidate.type === 'entity.parse.failed' ||
    candidate.status === 400 ||
    candidate.statusCode === 400 ||
    (err instanceof SyntaxError && (candidate.status === 400 || candidate.statusCode === 400))
  ) {
    recordDiagnosticError('INVALID_JSON', 400);
    res.status(400).json({
      success: false,
      message: 'Malformed JSON request body.',
      requestId,
      error: { code: 'INVALID_JSON' },
    });
    return;
  }
  if (candidate.type === 'entity.too.large' || candidate.status === 413 || candidate.statusCode === 413) {
    recordDiagnosticError('PAYLOAD_TOO_LARGE', 413);
    res.status(413).json({
      success: false,
      message: 'Request payload exceeds maximum allowed size.',
      requestId,
      error: { code: 'PAYLOAD_TOO_LARGE' },
    });
    return;
  }

  const prismaCode = candidate.code;
  if (prismaCode === 'P2002') {
    recordDiagnosticError('UNIQUE_CONSTRAINT_VIOLATION', 409);
    res.status(409).json({
      success: false,
      message: 'A record with this unique field already exists',
      requestId,
      error: { code: 'UNIQUE_CONSTRAINT_VIOLATION' },
    });
    return;
  }
  if (prismaCode === 'P2025') {
    recordDiagnosticError('RECORD_NOT_FOUND', 404);
    res.status(404).json({
      success: false,
      message: 'Requested record was not found',
      requestId,
      error: { code: 'RECORD_NOT_FOUND' },
    });
    return;
  }
  if (prismaCode === 'P2003') {
    recordDiagnosticError('FOREIGN_KEY_VIOLATION', 400);
    res.status(400).json({
      success: false,
      message: 'Invalid relational reference supplied',
      requestId,
      error: { code: 'FOREIGN_KEY_VIOLATION' },
    });
    return;
  }
  if (prismaCode === 'P2000' || prismaCode === 'P2023') {
    recordDiagnosticError('INVALID_INPUT', 400);
    res.status(400).json({
      success: false,
      message: 'Invalid identifier or input format.',
      requestId,
      error: { code: 'INVALID_INPUT' },
    });
    return;
  }

  if (isTransientDatabaseError(err)) {
    const category = prismaCode ? `DATABASE_${prismaCode}` : 'DATABASE_UNAVAILABLE';
    recordDiagnosticError(category, 503);
    emitStructuredErrorLog({
      requestId,
      method: req.method,
      path: req.path,
      statusCode: 503,
      errorCategory: category,
      message: sanitizeLogText(err),
    });
    res.setHeader('Retry-After', '2');
    res.status(503).json({
      success: false,
      message: 'Database service is temporarily busy or unavailable. Please retry in a moment.',
      requestId,
      error: { code: 'DATABASE_UNAVAILABLE' },
    });
    return;
  }

  recordDiagnosticError('INTERNAL_SERVER_ERROR', 500);
  emitStructuredErrorLog({
    requestId,
    method: req.method,
    path: req.path,
    statusCode: 500,
    errorCategory: prismaCode ? `UNHANDLED_${prismaCode}` : 'INTERNAL_SERVER_ERROR',
    message: sanitizeLogText(err),
  });

  res.status(500).json({
    success: false,
    message: 'Internal server error',
    requestId,
    error: { code: 'INTERNAL_SERVER_ERROR' },
  });
}
