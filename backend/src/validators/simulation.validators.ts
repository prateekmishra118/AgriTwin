import { z } from 'zod';

export const simulationCreateSchema = z.object({
  plotId: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(80).default('Scenario'),
  temperatureChange: z.number().min(-15).max(15).default(0),
  rainfallChange: z.number().min(-200).max(200).default(0),
  irrigationLevel: z.number().min(0).max(100),
  soilMoistureOverride: z.number().min(0).max(100).nullable().optional(),
  humidityChange: z.number().min(-40).max(40).default(0),
  horizonHours: z.number().int().min(6).max(72).default(24)
});

export const simulationApplySchema = z.object({
  confirm: z.literal(true, { error: 'Applying a scenario requires explicit confirmation (confirm: true).' })
});

export const simulationContextQuerySchema = z.object({
  plotId: z.string().min(1).max(64)
});

export const simulationListQuerySchema = z.object({
  plotId: z.string().max(64).optional()
});

export type SimulationCreateInput = z.infer<typeof simulationCreateSchema>;
