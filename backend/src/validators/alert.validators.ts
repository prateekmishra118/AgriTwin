import { z } from 'zod';

export const alertListQuerySchema = z.object({
  status: z.enum(['ACTIVE', 'ACKNOWLEDGED', 'RESOLVED', 'OPEN']).optional(),
  severity: z.enum(['CRITICAL', 'WARNING', 'INFO']).optional(),
  plotId: z.string().max(64).optional(),
  type: z
    .enum([
      'LOW_SOIL_MOISTURE',
      'HIGH_TEMPERATURE',
      'HIGH_HUMIDITY',
      'LOW_WATER_RESERVE',
      'EXCESSIVE_WATER_USE',
      'CROP_STRESS',
      'ABNORMAL_SENSOR_READING'
    ])
    .optional(),
  search: z.string().trim().max(80).optional(),
  sortBy: z.enum(['createdAt', 'severity', 'status']).default('createdAt'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(15)
});

export type AlertListQuery = z.infer<typeof alertListQuerySchema>;
