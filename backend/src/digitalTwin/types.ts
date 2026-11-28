export type CropKind = 'RICE' | 'WHEAT' | 'TOMATO' | 'COTTON' | 'MAIZE';
export type HealthState = 'HEALTHY' | 'WATER_STRESS' | 'HEAT_STRESS' | 'EXCESS_MOISTURE_RISK' | 'CRITICAL';
export type RiskLevelValue = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type IrrigationModeValue = 'OFF' | 'AUTO' | 'MANUAL';
export type IrrigationStatusValue = 'OFF' | 'IRRIGATING' | 'SCHEDULED';
export type AlertSeverityValue = 'CRITICAL' | 'WARNING' | 'INFO';
export type AlertTypeValue =
  | 'LOW_SOIL_MOISTURE'
  | 'HIGH_TEMPERATURE'
  | 'HIGH_HUMIDITY'
  | 'LOW_WATER_RESERVE'
  | 'EXCESSIVE_WATER_USE'
  | 'CROP_STRESS'
  | 'ABNORMAL_SENSOR_READING';
export type SensorKind =
  | 'SOIL_MOISTURE'
  | 'SOIL_TEMPERATURE'
  | 'AIR_TEMPERATURE'
  | 'HUMIDITY'
  | 'RAINFALL'
  | 'SOIL_PH'
  | 'LIGHT_INTENSITY'
  | 'WATER_LEVEL'
  | 'ENERGY_CONSUMPTION';
export type ReadingStatusValue = 'NORMAL' | 'WARNING' | 'CRITICAL';

export interface PlotState {
  soilMoisture: number;
  soilTemperature: number;
  soilPh: number;
  airTemperature: number;
  humidity: number;
  rainRate: number;
  recentRainfallMm: number;
  lightIntensity: number;
}

export interface CropProfile {
  cropType: CropKind;
  tempMin: number;
  tempMax: number;
  moistureMin: number;
  moistureMax: number;
  waterRequirementMm: number;
}

export interface Environment {
  temperature: number;
  humidity: number;
  rainRateMmPerHour: number;
  windSpeedKmh: number;
  lightIntensity: number;
}

export const RISK_ORDER: RiskLevelValue[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export function riskIndex(level: RiskLevelValue): number {
  return RISK_ORDER.indexOf(level);
}

export function maxRisk(a: RiskLevelValue, b: RiskLevelValue): RiskLevelValue {
  return riskIndex(a) >= riskIndex(b) ? a : b;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function round(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
