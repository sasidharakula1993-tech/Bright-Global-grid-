import rateLimit from 'express-rate-limit';

export interface AuthRateLimiterOptions {
  windowMs?: number;
  max?: number;
}

export function createAuthRateLimiter(options: AuthRateLimiterOptions = {}) {
  return rateLimit({
    windowMs: options.windowMs ?? 60_000,
    max: options.max ?? 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many authentication attempts. Please wait a minute before retrying.',
      error: { code: 'RATE_LIMITED' },
    },
  });
}
