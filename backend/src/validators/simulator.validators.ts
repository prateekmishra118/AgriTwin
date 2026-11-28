import { z } from 'zod';

export const simulatorSpeedSchema = z.object({
  speed: z.number().int().min(1).max(10)
});

export const simulatorFaultSchema = z.object({
  sensorId: z.string().min(1).max(64),
  ticks: z.number().int().min(1).max(20).default(4)
});
