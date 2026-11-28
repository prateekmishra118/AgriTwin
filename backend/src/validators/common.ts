import { z } from 'zod';

export const SENSOR_TYPES = [
  'SOIL_MOISTURE',
  'SOIL_TEMPERATURE',
  'AIR_TEMPERATURE',
  'HUMIDITY',
  'RAINFALL',
  'SOIL_PH',
  'LIGHT_INTENSITY',
  'WATER_LEVEL',
  'ENERGY_CONSUMPTION'
] as const;

export const CROP_TYPES = ['RICE', 'WHEAT', 'TOMATO', 'COTTON', 'MAIZE'] as const;
export const RANGES = ['1h', '6h', '24h', '7d'] as const;

export const idParamsSchema = z.object({ id: z.string().min(1).max(64) });

export const rangeSchema = z.enum(RANGES);

export type RangeValue = (typeof RANGES)[number];

export const RANGE_MS: Record<RangeValue, number> = {
  '1h': 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000
};
