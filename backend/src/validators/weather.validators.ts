import { z } from 'zod';
import { RANGES } from './common';

export const weatherQuerySchema = z.object({
  range: z.enum(RANGES).default('24h')
});

export const weatherEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('RAIN'),
    durationMinutes: z.number().int().min(5).max(720).default(60),
    intensityMmPerHour: z.number().min(0.5).max(40).default(6)
  }),
  z.object({
    type: z.literal('HEATWAVE'),
    durationMinutes: z.number().int().min(5).max(720).default(180),
    deltaC: z.number().min(1).max(15).default(7)
  }),
  z.object({ type: z.literal('CLEAR') })
]);

export type WeatherQuery = z.infer<typeof weatherQuerySchema>;
export type WeatherEventInput = z.infer<typeof weatherEventSchema>;
