import type { ReadingStatusValue, SensorKind } from './types';

export function readingStatus(value: number, normalMin: number, normalMax: number): ReadingStatusValue {
  if (value >= normalMin && value <= normalMax) return 'NORMAL';
  const span = Math.max(normalMax - normalMin, 1);
  const lowCritical = normalMin - span * 0.25;
  const highCritical = normalMax + span * 0.25;
  if (value < lowCritical || value > highCritical) return 'CRITICAL';
  return 'WARNING';
}

export const PHYSICAL_LIMITS: Record<SensorKind, [number, number]> = {
  SOIL_MOISTURE: [0, 100],
  SOIL_TEMPERATURE: [-5, 60],
  AIR_TEMPERATURE: [-10, 55],
  HUMIDITY: [0, 100],
  RAINFALL: [0, 150],
  SOIL_PH: [3, 10],
  LIGHT_INTENSITY: [0, 130],
  WATER_LEVEL: [0, 100],
  ENERGY_CONSUMPTION: [0, 60]
};

export const MAX_JUMP_PER_TICK: Record<SensorKind, number> = {
  SOIL_MOISTURE: 15,
  SOIL_TEMPERATURE: 6,
  AIR_TEMPERATURE: 8,
  HUMIDITY: 25,
  RAINFALL: 60,
  SOIL_PH: 1,
  LIGHT_INTENSITY: 50,
  WATER_LEVEL: 20,
  ENERGY_CONSUMPTION: 20
};

export function isAbnormalReading(type: SensorKind, value: number, previous: number | null): boolean {
  if (!Number.isFinite(value)) return true;
  const [min, max] = PHYSICAL_LIMITS[type];
  if (value < min || value > max) return true;
  if (previous !== null && Math.abs(value - previous) > MAX_JUMP_PER_TICK[type]) return true;
  return false;
}
