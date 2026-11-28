import { PHYSICAL_LIMITS } from '../digitalTwin/readingStatus';
import { clamp } from '../digitalTwin/types';
import type { Environment, PlotState, SensorKind } from '../digitalTwin/types';
import type { Rng } from './rng';

export const IRRIGATION_FLOW_L_PER_MIN = 15;
export const IRRIGATION_MOISTURE_GAIN_PER_MIN = 0.8;
export const RAIN_MOISTURE_GAIN_PER_MM = 1.4;

export function evaporationLossPerHour(airTemperature: number, light: number, humidity: number): number {
  const temperatureTerm = 0.07 * Math.max(0, airTemperature - 20);
  const lightTerm = 0.004 * Math.max(0, light - 40);
  const humidityTerm = 0.003 * Math.max(0, humidity - 50);
  return Math.max(0.15, 0.35 + temperatureTerm + lightTerm - humidityTerm);
}

export interface StepOptions {
  dtMinutes: number;
  irrigationMinutes: number;
}

export interface StepResult {
  state: PlotState;
  waterUsedL: number;
}

function relax(current: number, target: number, dtMinutes: number, tauMinutes: number): number {
  return current + (target - current) * (1 - Math.exp(-dtMinutes / tauMinutes));
}

export function stepPlotState(state: PlotState, env: Environment, options: StepOptions): StepResult {
  const dt = options.dtMinutes;
  const irrigationMinutes = clamp(options.irrigationMinutes, 0, dt);
  const irrigationFraction = dt > 0 ? irrigationMinutes / dt : 0;
  const rainMm = (env.rainRateMmPerHour * dt) / 60;

  const airTemperature = relax(state.airTemperature, env.temperature, dt, 40);
  const lightIntensity = relax(state.lightIntensity, env.lightIntensity, dt, 20);
  const humidityTarget = clamp(env.humidity + (state.soilMoisture - 50) * 0.12 + (env.rainRateMmPerHour > 0 ? 8 : 0), 5, 100);
  const humidity = relax(state.humidity, humidityTarget, dt, 60);

  const loss = (evaporationLossPerHour(airTemperature, lightIntensity, humidity) * dt) / 60;
  let soilMoisture =
    state.soilMoisture - loss + rainMm * RAIN_MOISTURE_GAIN_PER_MM + irrigationMinutes * IRRIGATION_MOISTURE_GAIN_PER_MIN;

  if (soilMoisture > 90) {
    soilMoisture -= (soilMoisture - 90) * (1 - Math.exp(-dt / 30));
  }
  soilMoisture = clamp(soilMoisture, 0, 100);

  const soilTemperatureTarget = airTemperature * 0.92 + 1.5 - irrigationFraction * 2;
  const soilTemperature = relax(state.soilTemperature, soilTemperatureTarget, dt, 180);

  let soilPh = relax(state.soilPh, 6.6, dt, 2880);
  soilPh -= 0.0004 * irrigationMinutes;
  soilPh = clamp(soilPh, 4.5, 8.5);

  const recentRainfallMm = state.recentRainfallMm * Math.exp(-dt / 360) + rainMm;

  return {
    state: {
      soilMoisture,
      soilTemperature,
      soilPh,
      airTemperature,
      humidity,
      rainRate: env.rainRateMmPerHour,
      recentRainfallMm,
      lightIntensity
    },
    waterUsedL: irrigationMinutes * IRRIGATION_FLOW_L_PER_MIN
  };
}

const NOISE_AMPLITUDE: Record<SensorKind, number> = {
  SOIL_MOISTURE: 0.25,
  SOIL_TEMPERATURE: 0.12,
  AIR_TEMPERATURE: 0.15,
  HUMIDITY: 0.5,
  RAINFALL: 0.05,
  SOIL_PH: 0.01,
  LIGHT_INTENSITY: 0.8,
  WATER_LEVEL: 0.1,
  ENERGY_CONSUMPTION: 0.08
};

export function applySensorNoise(type: SensorKind, value: number, rng: Rng): number {
  const [min, max] = PHYSICAL_LIMITS[type];
  return clamp(value + (rng() - 0.5) * 2 * NOISE_AMPLITUDE[type], min, max);
}
