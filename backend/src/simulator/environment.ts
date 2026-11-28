import { clamp } from '../digitalTwin/types';
import type { Environment } from '../digitalTwin/types';
import type { Rng } from './rng';

export const LOCAL_UTC_OFFSET_HOURS = 5.5;

export interface EnvironmentState extends Environment {
  rainIntensityMmPerHour: number;
  rainRemainingMin: number;
  heatwaveRemainingMin: number;
  heatwaveDeltaC: number;
}

export type EnvironmentEvent =
  | { type: 'RAIN'; durationMinutes: number; intensityMmPerHour?: number }
  | { type: 'HEATWAVE'; durationMinutes: number; deltaC?: number }
  | { type: 'CLEAR' };

export function localHour(simTime: Date): number {
  const utcHour = simTime.getUTCHours() + simTime.getUTCMinutes() / 60;
  return (utcHour + LOCAL_UTC_OFFSET_HOURS + 24) % 24;
}

function baseTemperature(hour: number): number {
  return 27 + 6 * Math.sin((2 * Math.PI * (hour - 9)) / 24);
}

function baseLight(hour: number): number {
  if (hour < 6 || hour > 18) return 0;
  return 95 * Math.sin((Math.PI * (hour - 6)) / 12);
}

export function initialEnvironment(simTime: Date): EnvironmentState {
  const hour = localHour(simTime);
  const temperature = baseTemperature(hour);
  return {
    temperature,
    humidity: clamp(65 - 1.8 * (temperature - 27), 20, 95),
    rainRateMmPerHour: 0,
    windSpeedKmh: 8,
    lightIntensity: baseLight(hour),
    rainIntensityMmPerHour: 0,
    rainRemainingMin: 0,
    heatwaveRemainingMin: 0,
    heatwaveDeltaC: 0
  };
}

function relax(current: number, target: number, dtMinutes: number, tauMinutes: number): number {
  return current + (target - current) * (1 - Math.exp(-dtMinutes / tauMinutes));
}

export function nextEnvironment(prev: EnvironmentState, simTime: Date, dtMinutes: number, rng: Rng): EnvironmentState {
  const hour = localHour(simTime);

  let rainRemainingMin = Math.max(0, prev.rainRemainingMin - dtMinutes);
  let rainIntensity = prev.rainIntensityMmPerHour;
  if (prev.rainRemainingMin <= 0) {
    const chance = 1 - Math.pow(1 - 0.012, dtMinutes / 60);
    if (rng() < chance) {
      rainRemainingMin = 30 + rng() * 150;
      rainIntensity = 2 + rng() * 10;
    }
  }
  const raining = rainRemainingMin > 0;
  if (!raining) rainIntensity = 0;

  const heatwaveRemainingMin = Math.max(0, prev.heatwaveRemainingMin - dtMinutes);
  const heatwaveActive = heatwaveRemainingMin > 0 || prev.heatwaveRemainingMin > 0;
  const heatwaveDeltaC = heatwaveActive ? prev.heatwaveDeltaC : 0;

  let temperatureTarget = baseTemperature(hour) + (heatwaveActive ? heatwaveDeltaC : 0);
  if (raining) temperatureTarget -= 3;
  const temperature = relax(prev.temperature, temperatureTarget, dtMinutes, 30) + (rng() - 0.5) * 0.3;

  const humidityTarget = clamp(65 - 1.8 * (temperatureTarget - 27) + (raining ? 20 : 0), 15, 98);
  const humidity = relax(prev.humidity, humidityTarget, dtMinutes, 25) + (rng() - 0.5) * 0.6;

  const lightTarget = baseLight(hour) * (raining ? 0.4 : 1);
  const lightIntensity = Math.max(0, relax(prev.lightIntensity, lightTarget, dtMinutes, 20) + (rng() - 0.5) * 1.2);

  const windTarget = 6 + rng() * 4 + (raining ? 6 : 0);
  const windSpeedKmh = relax(prev.windSpeedKmh, windTarget, dtMinutes, 45);

  return {
    temperature,
    humidity: clamp(humidity, 5, 100),
    rainRateMmPerHour: raining ? rainIntensity : 0,
    windSpeedKmh,
    lightIntensity,
    rainIntensityMmPerHour: rainIntensity,
    rainRemainingMin,
    heatwaveRemainingMin,
    heatwaveDeltaC
  };
}

export function applyEnvironmentEvent(env: EnvironmentState, event: EnvironmentEvent): EnvironmentState {
  switch (event.type) {
    case 'RAIN':
      return {
        ...env,
        rainRemainingMin: Math.max(1, event.durationMinutes),
        rainIntensityMmPerHour: clamp(event.intensityMmPerHour ?? 6, 0.5, 40),
        rainRateMmPerHour: clamp(event.intensityMmPerHour ?? 6, 0.5, 40)
      };
    case 'HEATWAVE':
      return {
        ...env,
        heatwaveRemainingMin: Math.max(1, event.durationMinutes),
        heatwaveDeltaC: clamp(event.deltaC ?? 7, 1, 15)
      };
    case 'CLEAR':
      return {
        ...env,
        rainRemainingMin: 0,
        rainIntensityMmPerHour: 0,
        rainRateMmPerHour: 0,
        heatwaveRemainingMin: 0,
        heatwaveDeltaC: 0
      };
  }
}
