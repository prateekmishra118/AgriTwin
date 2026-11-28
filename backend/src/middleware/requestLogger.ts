import morgan from 'morgan';
import type { RequestHandler } from 'express';
import { config } from '../config/env';

export function requestLogger(): RequestHandler {
  if (config.nodeEnv === 'test') {
    return (_req, _res, next) => next();
  }
  return morgan(config.isProduction ? 'combined' : 'dev');
}
