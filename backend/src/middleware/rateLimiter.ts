import { rateLimit, type Options } from 'express-rate-limit';
import { sendError } from '../utils/apiResponse';

interface RateLimiterOptions {
  windowMs: number;
  limit: number;
  message: string;
}

export function createRateLimiter(options: RateLimiterOptions): ReturnType<typeof rateLimit> {
  const cfg: Partial<Options> = {
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => sendError(res, options.message, 429)
  };
  return rateLimit(cfg);
}

export const apiLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 1500,
  message: 'Too many requests from this IP. Please try again later.'
});

export const writeLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  limit: 120,
  message: 'Too many changes in a short time. Please slow down.'
});
