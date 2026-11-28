import { describe, it, expect } from 'vitest';
import {
  alertKey,
  diffAlerts,
  evaluateAbnormalSensorAlert,
  evaluatePlotAlerts,
  evaluateReservoirAlert
} from './alertRules';
import { isAbnormalReading, readingStatus } from './readingStatus';
import { makeState, tomato } from './testFixtures';
import type { AlertTypeValue } from './types';

const input = (state = makeState(), irrigating = false) => ({
  plotName: 'Plot B',
  state,
  profile: tomato(),
  irrigating
});

describe('evaluatePlotAlerts', () => {
  it('produces no alerts for healthy conditions', () => {
    expect(evaluatePlotAlerts(input())).toEqual([]);
  });

  it('creates a LOW_SOIL_MOISTURE alert with cause, trigger and recommendation', () => {
    const alerts = evaluatePlotAlerts(input(makeState({ soilMoisture: 38 })));
    const alert = alerts.find((a) => a.type === 'LOW_SOIL_MOISTURE');
    expect(alert).toBeDefined();
    expect(alert!.cause).toContain('below the preferred range');
    expect(alert!.trigger).toContain('45%');
    expect(alert!.recommendation.action).toContain('Plot B');
  });

  it('creates a CRITICAL HIGH_TEMPERATURE alert for large excess', () => {
    const alerts = evaluatePlotAlerts(input(makeState({ airTemperature: 36 })));
    expect(alerts.find((a) => a.type === 'HIGH_TEMPERATURE')?.severity).toBe('CRITICAL');
  });

  it('creates a HIGH_HUMIDITY alert above 85%', () => {
    expect(evaluatePlotAlerts(input(makeState({ humidity: 90 }))).some((a) => a.type === 'HIGH_HUMIDITY')).toBe(true);
  });

  it('creates an EXCESSIVE_WATER_USE alert when irrigating saturated soil', () => {
    const alerts = evaluatePlotAlerts(input(makeState({ soilMoisture: 72 }), true));
    expect(alerts.some((a) => a.type === 'EXCESSIVE_WATER_USE')).toBe(true);
  });

  it('creates a CROP_STRESS alert when the stress index is high', () => {
    const alerts = evaluatePlotAlerts(input(makeState({ soilMoisture: 20, airTemperature: 36 })));
    expect(alerts.some((a) => a.type === 'CROP_STRESS')).toBe(true);
  });
});

describe('reservoir and sensor alerts', () => {
  it('creates a reservoir alert only below 30%', () => {
    expect(evaluateReservoirAlert(45, 'Plot A')).toBeNull();
    expect(evaluateReservoirAlert(25, 'Plot A')?.severity).toBe('WARNING');
    expect(evaluateReservoirAlert(10, 'Plot A')?.severity).toBe('CRITICAL');
  });

  it('describes abnormal sensor readings', () => {
    expect(evaluateAbnormalSensorAlert('Plot A', 'Soil moisture', 150).type).toBe('ABNORMAL_SENSOR_READING');
  });

  it('detects abnormal readings by physical limits and jumps', () => {
    expect(isAbnormalReading('SOIL_MOISTURE', 140, 50)).toBe(true);
    expect(isAbnormalReading('SOIL_MOISTURE', 80, 50)).toBe(true);
    expect(isAbnormalReading('SOIL_MOISTURE', 52, 50)).toBe(false);
    expect(isAbnormalReading('AIR_TEMPERATURE', Number.NaN, 25)).toBe(true);
  });

  it('classifies reading status against the normal range', () => {
    expect(readingStatus(50, 40, 75)).toBe('NORMAL');
    expect(readingStatus(35, 40, 75)).toBe('WARNING');
    expect(readingStatus(10, 40, 75)).toBe('CRITICAL');
  });
});

describe('diffAlerts', () => {
  const managed = new Set<AlertTypeValue>(['LOW_SOIL_MOISTURE', 'HIGH_TEMPERATURE']);
  const candidate = (type: AlertTypeValue) => ({
    plotId: 'p1',
    candidate: { ...evaluatePlotAlerts(input(makeState({ soilMoisture: 38 })))[0], type }
  });

  it('creates alerts that are not already open', () => {
    const diff = diffAlerts([candidate('LOW_SOIL_MOISTURE')], new Set(), new Set(), managed);
    expect(diff.toCreate).toHaveLength(1);
  });

  it('does not duplicate an already open alert', () => {
    const diff = diffAlerts([candidate('LOW_SOIL_MOISTURE')], new Set([alertKey('p1', 'LOW_SOIL_MOISTURE')]), new Set(), managed);
    expect(diff.toCreate).toHaveLength(0);
    expect(diff.toResolveKeys).toHaveLength(0);
  });

  it('resolves open alerts whose condition has cleared', () => {
    const diff = diffAlerts([], new Set([alertKey('p1', 'LOW_SOIL_MOISTURE')]), new Set(), managed);
    expect(diff.toResolveKeys).toEqual([alertKey('p1', 'LOW_SOIL_MOISTURE')]);
  });

  it('respects suppression after a manual resolve', () => {
    const diff = diffAlerts([candidate('LOW_SOIL_MOISTURE')], new Set(), new Set([alertKey('p1', 'LOW_SOIL_MOISTURE')]), managed);
    expect(diff.toCreate).toHaveLength(0);
  });

  it('never auto-resolves alert types it does not manage', () => {
    const diff = diffAlerts([], new Set([alertKey('p1', 'ABNORMAL_SENSOR_READING')]), new Set(), managed);
    expect(diff.toResolveKeys).toHaveLength(0);
  });
});
