import { profileFor } from './cropProfiles';
import type { CropProfile, Environment, PlotState } from './types';

export function makeState(overrides: Partial<PlotState> = {}): PlotState {
  return {
    soilMoisture: 55,
    soilTemperature: 24,
    soilPh: 6.5,
    airTemperature: 27,
    humidity: 62,
    rainRate: 0,
    recentRainfallMm: 5,
    lightIntensity: 60,
    ...overrides
  };
}

export function makeEnv(overrides: Partial<Environment> = {}): Environment {
  return {
    temperature: 27,
    humidity: 62,
    rainRateMmPerHour: 0,
    windSpeedKmh: 8,
    lightIntensity: 60,
    ...overrides
  };
}

export function tomato(): CropProfile {
  return profileFor('TOMATO');
}
