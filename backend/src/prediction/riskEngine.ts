import { clamp, maxRisk, riskIndex, round } from '../digitalTwin/types';
import type { CropProfile, HealthState, PlotState, RiskLevelValue } from '../digitalTwin/types';

export type RiskKind = 'WATER_STRESS' | 'HEAT_STRESS' | 'EXCESS_MOISTURE';

export interface RiskFinding {
  kind: RiskKind;
  level: RiskLevelValue;
  reasons: string[];
}

export interface CropCondition {
  health: HealthState;
  riskLevel: RiskLevelValue;
  stressIndex: number;
  findings: RiskFinding[];
}

const LEVELS: RiskLevelValue[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

function bump(level: RiskLevelValue): RiskLevelValue {
  return LEVELS[Math.min(LEVELS.length - 1, riskIndex(level) + 1)];
}

function rangeWidth(profile: CropProfile): number {
  return Math.max(profile.moistureMax - profile.moistureMin, 10);
}

export function waterDeficitRatio(state: PlotState, profile: CropProfile): number {
  return (profile.moistureMin - state.soilMoisture) / rangeWidth(profile);
}

export function evaluateWaterStress(state: PlotState, profile: CropProfile): RiskFinding | null {
  const d = waterDeficitRatio(state, profile);
  if (d <= 0) return null;
  let level: RiskLevelValue = d <= 0.1 ? 'LOW' : d <= 0.3 ? 'MEDIUM' : d <= 0.6 ? 'HIGH' : 'CRITICAL';
  const reasons = [
    `Soil moisture ${round(state.soilMoisture)}% is below the preferred range (${profile.moistureMin}–${profile.moistureMax}%)`
  ];
  if (state.airTemperature > profile.tempMax) {
    reasons.push(
      `Air temperature ${round(state.airTemperature)}°C is above the preferred maximum (${profile.tempMax}°C), increasing water demand`
    );
    level = bump(level);
  }
  if (state.recentRainfallMm < 2) {
    reasons.push(`Low recent rainfall (${round(state.recentRainfallMm)} mm)`);
  }
  return { kind: 'WATER_STRESS', level, reasons };
}

export function evaluateHeatStress(state: PlotState, profile: CropProfile): RiskFinding | null {
  const excess = state.airTemperature - profile.tempMax;
  if (excess <= 0) return null;
  const level: RiskLevelValue = excess <= 2 ? 'LOW' : excess <= 4 ? 'MEDIUM' : excess <= 7 ? 'HIGH' : 'CRITICAL';
  const reasons = [
    `Air temperature ${round(state.airTemperature)}°C exceeds the preferred maximum (${profile.tempMax}°C) by ${round(excess)}°C`
  ];
  if (state.soilMoisture < profile.moistureMin) {
    reasons.push('Low soil moisture reduces evaporative cooling of the crop canopy');
  }
  return { kind: 'HEAT_STRESS', level, reasons };
}

export function evaluateExcessMoisture(state: PlotState, profile: CropProfile): RiskFinding | null {
  const excess = state.soilMoisture - profile.moistureMax;
  if (excess <= 0) return null;
  const width = rangeWidth(profile);
  const reasons = [
    `Soil moisture ${round(state.soilMoisture)}% is above the preferred range (${profile.moistureMin}–${profile.moistureMax}%)`
  ];
  let level: RiskLevelValue = 'LOW';
  if (state.humidity > 80) {
    reasons.push(`Humidity ${round(state.humidity)}% is high, favouring fungal disease`);
    level = 'MEDIUM';
  }
  if (state.recentRainfallMm > 20) {
    reasons.push(`Substantial recent rainfall (${round(state.recentRainfallMm)} mm)`);
    level = bump(level);
  }
  if (excess > width * 0.3 && state.humidity > 85) {
    level = maxRisk(level, 'HIGH');
  }
  return { kind: 'EXCESS_MOISTURE', level, reasons };
}

export function computeStressIndex(state: PlotState, profile: CropProfile): number {
  const water = clamp(waterDeficitRatio(state, profile) / 0.8, 0, 1);
  const heat = clamp((state.airTemperature - profile.tempMax) / 9, 0, 1);
  const wet = clamp((state.soilMoisture - profile.moistureMax) / rangeWidth(profile) / 0.5, 0, 1) * 0.6;
  const components = [water, heat, wet];
  const max = Math.max(...components);
  const sum = components.reduce((a, b) => a + b, 0);
  return round(100 * Math.min(1, max + 0.25 * (sum - max)), 1);
}

const KIND_PRIORITY: RiskKind[] = ['WATER_STRESS', 'HEAT_STRESS', 'EXCESS_MOISTURE'];

export function evaluateCropCondition(state: PlotState, profile: CropProfile): CropCondition {
  const findings = [
    evaluateWaterStress(state, profile),
    evaluateHeatStress(state, profile),
    evaluateExcessMoisture(state, profile)
  ].filter((f): f is RiskFinding => f !== null);

  let riskLevel: RiskLevelValue = 'LOW';
  for (const f of findings) riskLevel = maxRisk(riskLevel, f.level);

  const significant = findings
    .filter((f) => riskIndex(f.level) >= riskIndex('MEDIUM'))
    .sort(
      (a, b) =>
        riskIndex(b.level) - riskIndex(a.level) || KIND_PRIORITY.indexOf(a.kind) - KIND_PRIORITY.indexOf(b.kind)
    );

  let health: HealthState = 'HEALTHY';
  if (significant.length > 0) {
    const worst = significant[0];
    if (worst.level === 'CRITICAL') health = 'CRITICAL';
    else if (worst.kind === 'WATER_STRESS') health = 'WATER_STRESS';
    else if (worst.kind === 'HEAT_STRESS') health = 'HEAT_STRESS';
    else health = 'EXCESS_MOISTURE_RISK';
  }

  return { health, riskLevel, stressIndex: computeStressIndex(state, profile), findings };
}

export interface ResourceRiskInput {
  reservoirPercent: number;
  irrigating: boolean;
  moisture: number;
  moistureMax: number;
}

export function evaluateResourceRisks(input: ResourceRiskInput): RiskFinding[] {
  const findings: RiskFinding[] = [];
  if (input.reservoirPercent < 30) {
    findings.push({
      kind: 'WATER_STRESS',
      level: input.reservoirPercent < 15 ? 'CRITICAL' : 'HIGH',
      reasons: [`Water reservoir at ${round(input.reservoirPercent)}% of capacity`]
    });
  }
  if (input.irrigating && input.moisture > input.moistureMax) {
    findings.push({
      kind: 'EXCESS_MOISTURE',
      level: 'MEDIUM',
      reasons: [`Irrigation is running while soil moisture (${round(input.moisture)}%) is already above the preferred maximum`]
    });
  }
  return findings;
}
