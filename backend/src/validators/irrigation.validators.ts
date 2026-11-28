import { z } from 'zod';

export const irrigationActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('START'),
    plotId: z.string().min(1).max(64),
    durationMinutes: z.number().int().min(1).max(120).default(12)
  }),
  z.object({
    action: z.literal('STOP'),
    plotId: z.string().min(1).max(64)
  }),
  z.object({
    action: z.literal('SET_MODE'),
    plotId: z.string().min(1).max(64),
    mode: z.enum(['OFF', 'AUTO', 'MANUAL']),
    moistureThreshold: z.number().min(5).max(95).optional()
  })
]);

export type IrrigationActionInput = z.infer<typeof irrigationActionSchema>;

export const estimateQuerySchema = z.object({
  minutes: z.coerce.number().int().min(1).max(120).default(12)
});

export type EstimateQuery = z.infer<typeof estimateQuerySchema>;
