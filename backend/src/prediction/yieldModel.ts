import { CROP_DEFAULTS } from '../digitalTwin/cropProfiles';
import { clamp, round } from '../digitalTwin/types';
import type { CropKind } from '../digitalTwin/types';

export function estimateYieldKg(cropType: CropKind, areaHa: number, meanStressIndex: number): number {
  const base = CROP_DEFAULTS[cropType].baseYieldKgPerHa * areaHa;
  const penalty = 0.6 * (clamp(meanStressIndex, 0, 100) / 100);
  return round(base * (1 - penalty), 0);
}
