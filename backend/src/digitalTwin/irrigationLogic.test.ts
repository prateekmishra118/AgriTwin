import { describe, it, expect } from 'vitest';
import { autoStopLevel, decideIrrigation, estimateIrrigation } from './irrigationLogic';
import type { IrrigationDecisionInput } from './irrigationLogic';

const base: IrrigationDecisionInput = {
  mode: 'AUTO',
  moisture: 50,
  threshold: 45,
  moistureMax: 65,
  irrigating: false,
  elapsedMinutes: 0,
  targetMinutes: null,
  reservoirPercent: 80
};

describe('decideIrrigation', () => {
  it('starts in AUTO mode when moisture falls below the threshold', () => {
    expect(decideIrrigation({ ...base, moisture: 40 })).toBe('START');
  });

  it('does not start when moisture is above the threshold', () => {
    expect(decideIrrigation(base)).toBe('NONE');
  });

  it('never starts automatically in MANUAL or OFF mode', () => {
    expect(decideIrrigation({ ...base, mode: 'MANUAL', moisture: 20 })).toBe('NONE');
    expect(decideIrrigation({ ...base, mode: 'OFF', moisture: 20 })).toBe('NONE');
  });

  it('does not start when the reservoir is nearly empty', () => {
    expect(decideIrrigation({ ...base, moisture: 20, reservoirPercent: 3 })).toBe('NONE');
  });

  it('stops an automatic run once the stop level is reached', () => {
    const stop = autoStopLevel(45, 65);
    expect(decideIrrigation({ ...base, irrigating: true, moisture: stop - 1 })).toBe('NONE');
    expect(decideIrrigation({ ...base, irrigating: true, moisture: stop })).toBe('STOP');
  });

  it('stops a manual run when its duration has elapsed', () => {
    const run = { ...base, mode: 'MANUAL' as const, irrigating: true, targetMinutes: 12, moisture: 30 };
    expect(decideIrrigation({ ...run, elapsedMinutes: 6 })).toBe('NONE');
    expect(decideIrrigation({ ...run, elapsedMinutes: 12 })).toBe('STOP');
  });

  it('stops when the mode is switched OFF, the reservoir empties, or soil is waterlogged', () => {
    expect(decideIrrigation({ ...base, irrigating: true, mode: 'OFF' })).toBe('STOP');
    expect(decideIrrigation({ ...base, irrigating: true, reservoirPercent: 2 })).toBe('STOP');
    expect(decideIrrigation({ ...base, irrigating: true, targetMinutes: 60, moisture: 96 })).toBe('STOP');
  });
});

describe('estimateIrrigation', () => {
  it('estimates 15 L per minute', () => {
    expect(estimateIrrigation(12)).toEqual({ durationMinutes: 12, waterUsedL: 180 });
  });
});
