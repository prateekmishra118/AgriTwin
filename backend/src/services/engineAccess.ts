import { twinEngine } from '../digitalTwin/engineInstance';
import { EngineError } from '../digitalTwin/twinEngine';
import { ApiError } from '../middleware/errorHandler';
import { RANGE_MS } from '../validators/common';
import type { RangeValue } from '../validators/common';

export async function guard<T>(fn: () => T | Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof EngineError) {
      throw new ApiError(err.status, err.message);
    }
    throw err;
  }
}

export function currentSimTime(): Date {
  return twinEngine.isReady() ? twinEngine.getSimTime() : new Date();
}

export function windowFor(range: RangeValue): { start: Date; end: Date } {
  const end = currentSimTime();
  return { start: new Date(end.getTime() - RANGE_MS[range]), end };
}

export const MODEL_DISCLAIMER =
  'Values and recommendations are model-based estimates computed from simulated sensor data. They are not guaranteed real-world agricultural advice.';
