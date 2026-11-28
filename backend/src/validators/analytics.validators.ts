import { z } from 'zod';
import { CROP_TYPES, RANGES } from './common';

export const analyticsQuerySchema = z.object({
  range: z.enum(RANGES).default('24h'),
  plotId: z.string().max(64).optional(),
  crop: z.enum(CROP_TYPES).optional()
});

export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
