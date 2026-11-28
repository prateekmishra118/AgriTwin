import { evaluateCropCondition } from '../prediction/riskEngine';
import { riskIndex, round } from './types';
import type { AlertSeverityValue, AlertTypeValue, CropProfile, PlotState } from './types';

export interface AlertCandidate {
  type: AlertTypeValue;
  severity: AlertSeverityValue;
  message: string;
  value: number | null;
  cause: string;
  trigger: string;
  recommendation: { title: string; description: string; action: string };
}

export interface PlotAlertInput {
  plotName: string;
  state: PlotState;
  profile: CropProfile;
  irrigating: boolean;
}

export function evaluatePlotAlerts(input: PlotAlertInput): AlertCandidate[] {
  const { plotName, state, profile, irrigating } = input;
  const alerts: AlertCandidate[] = [];
  const condition = evaluateCropCondition(state, profile);
  const water = condition.findings.find((f) => f.kind === 'WATER_STRESS');

  if (water && riskIndex(water.level) >= riskIndex('MEDIUM')) {
    alerts.push({
      type: 'LOW_SOIL_MOISTURE',
      severity: riskIndex(water.level) >= riskIndex('HIGH') ? 'CRITICAL' : 'WARNING',
      message: `Soil moisture in ${plotName} is ${round(state.soilMoisture)}%, below the preferred range for ${profile.cropType.toLowerCase()}.`,
      value: round(state.soilMoisture),
      cause: water.reasons.join('. '),
      trigger: `Soil moisture < ${profile.moistureMin}% (preferred minimum)`,
      recommendation: {
        title: 'Increase irrigation',
        description: `Soil moisture is below the ${profile.moistureMin}% minimum for ${profile.cropType.toLowerCase()}.`,
        action: `Start an irrigation cycle for ${plotName} or switch it to AUTO mode.`
      }
    });
  }

  const tempExcess = state.airTemperature - profile.tempMax;
  const heat = condition.findings.find((f) => f.kind === 'HEAT_STRESS');
  if (heat && riskIndex(heat.level) >= riskIndex('MEDIUM')) {
    alerts.push({
      type: 'HIGH_TEMPERATURE',
      severity: tempExcess > 4 ? 'CRITICAL' : 'WARNING',
      message: `Air temperature in ${plotName} is ${round(state.airTemperature)}°C, above the safe range for ${profile.cropType.toLowerCase()}.`,
      value: round(state.airTemperature),
      cause: `Air temperature exceeds the preferred maximum (${profile.tempMax}°C) by ${round(tempExcess)}°C`,
      trigger: `Air temperature > ${profile.tempMax}°C`,
      recommendation: {
        title: 'Mitigate heat stress',
        description: 'High temperature raises water demand and heat-stress risk.',
        action: `Increase irrigation frequency for ${plotName} and monitor conditions closely.`
      }
    });
  }

  if (state.humidity > 85) {
    alerts.push({
      type: 'HIGH_HUMIDITY',
      severity: state.humidity > 95 ? 'CRITICAL' : 'WARNING',
      message: `Humidity in ${plotName} is ${round(state.humidity)}%, raising fungal disease risk.`,
      value: round(state.humidity),
      cause: 'Sustained high humidity combined with moist soil',
      trigger: 'Humidity > 85%',
      recommendation: {
        title: 'Reduce excess moisture',
        description: 'High humidity favours fungal disease in many crops.',
        action: `Reduce irrigation for ${plotName} and inspect plants for disease symptoms.`
      }
    });
  }

  if (condition.stressIndex >= 60) {
    alerts.push({
      type: 'CROP_STRESS',
      severity: condition.stressIndex >= 80 ? 'CRITICAL' : 'WARNING',
      message: `Estimated crop stress in ${plotName} is ${round(condition.stressIndex, 0)}/100.`,
      value: round(condition.stressIndex, 0),
      cause: condition.findings.flatMap((f) => f.reasons).join('. ') || 'Combined environmental stress',
      trigger: 'Stress index >= 60 (model-based estimate)',
      recommendation: {
        title: 'Address crop stress drivers',
        description: 'The model estimates elevated stress from the current conditions.',
        action: `Review the contributing factors for ${plotName} and use the Simulation Lab to test corrective actions.`
      }
    });
  }

  if (irrigating && state.soilMoisture > profile.moistureMax) {
    alerts.push({
      type: 'EXCESSIVE_WATER_USE',
      severity: 'WARNING',
      message: `Irrigation is running in ${plotName} although soil moisture is ${round(state.soilMoisture)}%, above the preferred maximum.`,
      value: round(state.soilMoisture),
      cause: 'Irrigation active while soil moisture exceeds the preferred range',
      trigger: `Irrigating with soil moisture > ${profile.moistureMax}%`,
      recommendation: {
        title: 'Stop irrigation',
        description: 'Additional water is being applied to already saturated soil.',
        action: `Stop irrigation for ${plotName}.`
      }
    });
  }

  return alerts;
}

export function evaluateReservoirAlert(reservoirPercent: number, plotName: string): AlertCandidate | null {
  if (reservoirPercent >= 30) return null;
  return {
    type: 'LOW_WATER_RESERVE',
    severity: reservoirPercent < 15 ? 'CRITICAL' : 'WARNING',
    message: `Farm water reservoir is at ${round(reservoirPercent)}% of capacity.`,
    value: round(reservoirPercent),
    cause: 'Water consumption exceeds reservoir refill rate',
    trigger: 'Reservoir level < 30%',
    recommendation: {
      title: 'Conserve water',
      description: 'Reservoir level is low; irrigation will be halted when it is nearly empty.',
      action: `Prioritise irrigation for the most stressed plots, starting with ${plotName}, and reduce non-essential use.`
    }
  };
}

export function evaluateAbnormalSensorAlert(plotName: string, sensorLabel: string, value: number): AlertCandidate {
  return {
    type: 'ABNORMAL_SENSOR_READING',
    severity: 'WARNING',
    message: `${sensorLabel} sensor in ${plotName} reported an implausible value (${round(value)}).`,
    value: round(value),
    cause: 'Reading is outside physical limits or changed implausibly fast',
    trigger: 'Reading outside plausible range or jump exceeds limit',
    recommendation: {
      title: 'Inspect sensor',
      description: 'The reading was rejected and the digital twin kept its last validated value.',
      action: `Check the ${sensorLabel.toLowerCase()} sensor hardware and wiring in ${plotName}.`
    }
  };
}

export interface ActiveAlertKey {
  plotId: string;
  type: AlertTypeValue;
}

export function alertKey(plotId: string, type: AlertTypeValue): string {
  return `${plotId}:${type}`;
}

export interface AlertDiff {
  toCreate: Array<{ plotId: string; candidate: AlertCandidate }>;
  toResolveKeys: string[];
}

export function diffAlerts(
  desired: Array<{ plotId: string; candidate: AlertCandidate }>,
  openKeys: Set<string>,
  suppressedKeys: Set<string>,
  managedTypes: Set<AlertTypeValue>
): AlertDiff {
  const desiredKeys = new Set(desired.map((d) => alertKey(d.plotId, d.candidate.type)));
  const toCreate = desired.filter((d) => {
    const key = alertKey(d.plotId, d.candidate.type);
    return !openKeys.has(key) && !suppressedKeys.has(key);
  });
  const toResolveKeys = [...openKeys].filter((key) => {
    const type = key.split(':')[1] as AlertTypeValue;
    return managedTypes.has(type) && !desiredKeys.has(key);
  });
  return { toCreate, toResolveKeys };
}
