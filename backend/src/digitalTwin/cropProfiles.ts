import type { CropKind, CropProfile, SensorKind } from './types';

interface CropDefaults {
  tempMin: number;
  tempMax: number;
  moistureMin: number;
  moistureMax: number;
  waterRequirementMm: number;
  growthDays: number;
  baseYieldKgPerHa: number;
}

export const CROP_DEFAULTS: Record<CropKind, CropDefaults> = {
  RICE: { tempMin: 20, tempMax: 35, moistureMin: 60, moistureMax: 85, waterRequirementMm: 1200, growthDays: 120, baseYieldKgPerHa: 4500 },
  WHEAT: { tempMin: 10, tempMax: 25, moistureMin: 35, moistureMax: 55, waterRequirementMm: 450, growthDays: 130, baseYieldKgPerHa: 3500 },
  TOMATO: { tempMin: 18, tempMax: 29, moistureMin: 45, moistureMax: 65, waterRequirementMm: 600, growthDays: 110, baseYieldKgPerHa: 25000 },
  COTTON: { tempMin: 20, tempMax: 35, moistureMin: 30, moistureMax: 50, waterRequirementMm: 700, growthDays: 160, baseYieldKgPerHa: 1800 },
  MAIZE: { tempMin: 18, tempMax: 32, moistureMin: 40, moistureMax: 60, waterRequirementMm: 600, growthDays: 105, baseYieldKgPerHa: 5500 }
};

export function profileFor(cropType: CropKind): CropProfile {
  const d = CROP_DEFAULTS[cropType];
  return {
    cropType,
    tempMin: d.tempMin,
    tempMax: d.tempMax,
    moistureMin: d.moistureMin,
    moistureMax: d.moistureMax,
    waterRequirementMm: d.waterRequirementMm
  };
}

export interface SensorDefinition {
  type: SensorKind;
  unit: string;
  normalMin: number;
  normalMax: number;
}

export const PLOT_SENSOR_TYPES: SensorKind[] = [
  'SOIL_MOISTURE',
  'SOIL_TEMPERATURE',
  'AIR_TEMPERATURE',
  'HUMIDITY',
  'RAINFALL',
  'SOIL_PH',
  'LIGHT_INTENSITY'
];

export const UTILITY_SENSOR_TYPES: SensorKind[] = ['WATER_LEVEL', 'ENERGY_CONSUMPTION'];

export function sensorDefinition(type: SensorKind, profile: CropProfile): SensorDefinition {
  switch (type) {
    case 'SOIL_MOISTURE':
      return { type, unit: '%', normalMin: profile.moistureMin, normalMax: profile.moistureMax };
    case 'SOIL_TEMPERATURE':
      return { type, unit: '°C', normalMin: 15, normalMax: 32 };
    case 'AIR_TEMPERATURE':
      return { type, unit: '°C', normalMin: profile.tempMin, normalMax: profile.tempMax };
    case 'HUMIDITY':
      return { type, unit: '%', normalMin: 40, normalMax: 85 };
    case 'RAINFALL':
      return { type, unit: 'mm/h', normalMin: 0, normalMax: 15 };
    case 'SOIL_PH':
      return { type, unit: 'pH', normalMin: 5.8, normalMax: 7.2 };
    case 'LIGHT_INTENSITY':
      return { type, unit: 'klux', normalMin: 15, normalMax: 100 };
    case 'WATER_LEVEL':
      return { type, unit: '%', normalMin: 30, normalMax: 100 };
    case 'ENERGY_CONSUMPTION':
      return { type, unit: 'kW', normalMin: 0, normalMax: 8 };
  }
}
