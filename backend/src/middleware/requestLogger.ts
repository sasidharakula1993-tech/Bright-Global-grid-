import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}

const SENSITIVE_PATTERNS: Array<[RegExp, string]> = [
  [/postgres(?:ql)?:\/\/[^\s'"]+/gi, 'postgresql://[REDACTED]'],
  [/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]'],
  [/eyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/g, '[JWT_REDACTED]'],
  [/(password|secret|token|apikey|cookie)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]'],
];

export function sanitizeLogText(input: unknown): string {
  const raw = input instanceof Error ? input.message : String(input ?? 'Unknown error');
  let clean = raw.slice(0, 400);
  for (const [pattern, replacement] of SENSITIVE_PATTERNS) {
    clean = clean.replace(pattern, replacement);
  }
  return clean;
}

const diagnostics = {
  startedAtMs: Date.now(),
  totalRequests: 0,
  serverErrors5xx: 0,
  dbUnavailable503: 0,
  slowRequests: 0,
  errorCategories: {} as Record<string, number>,
};

export function recordDiagnosticError(category: string, statusCode: number): void {
  if (statusCode >= 500) {
    diagnostics.serverErrors5xx += 1;
  }
  if (statusCode === 503) {
    diagnostics.dbUnavailable503 += 1;
  }
  diagnostics.errorCategories[category] = (diagnostics.errorCategories[category] ?? 0) + 1;
}

export function getDiagnosticsSnapshot() {
  return {
    uptimeSeconds: Math.floor((Date.now() - diagnostics.startedAtMs) / 1000),
    totalRequests: diagnostics.totalRequests,
    serverErrors5xx: diagnostics.serverErrors5xx,
    dbUnavailable503: diagnostics.dbUnavailable503,
    slowRequests: diagnostics.slowRequests,
    errorCategories: { ...diagnostics.errorCategories },
  };
}

export function emitStructuredErrorLog(entry: {
  requestId: string;
  method: string;
  path: string;
  statusCode: number;
  errorCategory: string;
  message: string;
  durationMs?: number;
}): void {
  if (process.env.NODE_ENV === 'test') return;
  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: entry.statusCode >= 500 ? 'error' : 'warn',
      service: 'bright-grid-global-api',
      requestId: entry.requestId,
      method: entry.method,
      endpoint: entry.path,
      status: entry.statusCode,
      durationMs: entry.durationMs ?? null,
      errorCategory: entry.errorCategory,
      message: sanitizeLogText(entry.message),
    }),
  );
}

/**
 * Attaches X-Request-Id and monitors slow requests / 5xx error counts without logging PII or secrets.
 */
export function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incomingId =
    typeof req.headers['x-request-id'] === 'string' && req.headers['x-request-id'].trim()
      ? req.headers['x-request-id'].trim().slice(0, 64)
      : crypto.randomUUID();

  req.requestId = incomingId;
  res.setHeader('X-Request-Id', incomingId);

  const startedAt = Date.now();
  diagnostics.totalRequests += 1;

  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    if (durationMs >= 1500) {
      diagnostics.slowRequests += 1;
      if (process.env.NODE_ENV !== 'test') {
        console.warn(
          JSON.stringify({
            timestamp: new Date().toISOString(),
            level: 'warn',
            service: 'bright-grid-global-api',
            requestId: incomingId,
            method: req.method,
            endpoint: req.path,
            status: res.statusCode,
            durationMs,
            errorCategory: 'SLOW_REQUEST',
          }),
        );
      }
    }
  });

  next();
}
