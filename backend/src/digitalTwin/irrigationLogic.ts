import { IRRIGATION_FLOW_L_PER_MIN } from '../simulator/physics';
import type { IrrigationModeValue } from './types';

export type IrrigationDecision = 'START' | 'STOP' | 'NONE';

export interface IrrigationDecisionInput {
  mode: IrrigationModeValue;
  moisture: number;
  threshold: number;
  moistureMax: number;
  irrigating: boolean;
  elapsedMinutes: number;
  targetMinutes: number | null;
  reservoirPercent: number;
}

export function autoStopLevel(threshold: number, moistureMax: number): number {
  return Math.min(moistureMax - 1, threshold + 20);
}

export function decideIrrigation(input: IrrigationDecisionInput): IrrigationDecision {
  if (input.irrigating) {
    if (input.reservoirPercent < 3) return 'STOP';
    if (input.mode === 'OFF') return 'STOP';
    if (input.moisture >= 95) return 'STOP';
    if (input.targetMinutes !== null) {
      return input.elapsedMinutes >= input.targetMinutes ? 'STOP' : 'NONE';
    }
    return input.moisture >= autoStopLevel(input.threshold, input.moistureMax) ? 'STOP' : 'NONE';
  }
  if (input.mode === 'AUTO' && input.reservoirPercent >= 5 && input.moisture < input.threshold) {
    return 'START';
  }
  return 'NONE';
}

export interface IrrigationEstimate {
  durationMinutes: number;
  waterUsedL: number;
}

export function estimateIrrigation(durationMinutes: number): IrrigationEstimate {
  return { durationMinutes, waterUsedL: durationMinutes * IRRIGATION_FLOW_L_PER_MIN };
}
