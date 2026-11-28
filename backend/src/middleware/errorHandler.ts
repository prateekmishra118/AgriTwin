import type { NextFunction, Request, Response } from 'express';
import { config } from '../config/env';
import { sendError } from '../utils/apiResponse';

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly errors?: Array<{ field: string; message: string }>;

  constructor(statusCode: number, message: string, errors?: Array<{ field: string; message: string }>) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

export function notFoundHandler(req: Request, res: Response): void {
  sendError(res, `API route not found: ${req.method} ${req.originalUrl}`, 404);
}

function getKnownHttpStatus(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const e = err as { status?: unknown; statusCode?: unknown };
  const candidate = typeof e.status === 'number' ? e.status : typeof e.statusCode === 'number' ? e.statusCode : undefined;
  return candidate && candidate >= 400 && candidate < 500 ? candidate : undefined;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ApiError) {
    sendError(res, err.message, err.statusCode, err.errors);
    return;
  }

  const status = getKnownHttpStatus(err);
  if (status) {
    sendError(res, err instanceof Error ? err.message : 'Request error.', status);
    return;
  }

  console.error('Unhandled error:', err);
  const message =
    config.isProduction || !(err instanceof Error) ? 'An unexpected server error occurred.' : err.message;
  sendError(res, message, 500);
}
