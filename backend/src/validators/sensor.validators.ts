import { z } from 'zod';
import { RANGES, SENSOR_TYPES } from './common';

export const sensorListQuerySchema = z.object({
  plotId: z.string().max(64).optional(),
  type: z.enum(SENSOR_TYPES).optional(),
  status: z.enum(['NORMAL', 'WARNING', 'CRITICAL']).optional(),
  search: z.string().trim().max(60).optional()
});

export const readingsQuerySchema = z
  .object({
    sensorId: z.string().max(64).optional(),
    plotId: z.string().max(64).optional(),
    type: z.enum(SENSOR_TYPES).optional(),
    range: z.enum(RANGES).default('6h'),
    limit: z.coerce.number().int().min(10).max(1000).default(300)
  })
  .refine((q) => q.sensorId || (q.plotId && q.type), {
    message: 'Provide either sensorId, or both plotId and type.'
  });

export type SensorListQuery = z.infer<typeof sensorListQuerySchema>;
export type ReadingsQuery = z.infer<typeof readingsQuerySchema>;
