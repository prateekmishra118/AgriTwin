import { describe, it, expect } from 'vitest';
import { evaluateCropCondition, evaluateResourceRisks } from './riskEngine';
import { estimateYieldKg } from './yieldModel';
import { makeState, tomato } from '../digitalTwin/testFixtures';

describe('evaluateCropCondition', () => {
  it('reports a healthy plot with low risk when conditions are in range', () => {
    const result = evaluateCropCondition(makeState({ soilMoisture: 55, airTemperature: 26 }), tomato());
    expect(result.health).toBe('HEALTHY');
    expect(result.riskLevel).toBe('LOW');
    expect(result.stressIndex).toBe(0);
  });

  it('flags water stress with reasons when soil moisture is below the preferred range', () => {
    const result = evaluateCropCondition(makeState({ soilMoisture: 38, recentRainfallMm: 0 }), tomato());
    expect(result.health).toBe('WATER_STRESS');
    const water = result.findings.find((f) => f.kind === 'WATER_STRESS');
    expect(water?.reasons.join(' ')).toContain('below the preferred range');
    expect(water?.reasons.join(' ')).toContain('Low recent rainfall');
  });

  it('raises the water stress level when heat aggravates the deficit', () => {
    const cool = evaluateCropCondition(makeState({ soilMoisture: 38, airTemperature: 25 }), tomato());
    const hot = evaluateCropCondition(makeState({ soilMoisture: 38, airTemperature: 34 }), tomato());
    const levels = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
    const cw = cool.findings.find((f) => f.kind === 'WATER_STRESS')!;
    const hw = hot.findings.find((f) => f.kind === 'WATER_STRESS')!;
    expect(levels.indexOf(hw.level)).toBeGreaterThan(levels.indexOf(cw.level));
  });

  it('flags heat stress when air temperature exceeds the preferred maximum', () => {
    const result = evaluateCropCondition(makeState({ airTemperature: 35 }), tomato());
    expect(result.health).toBe('HEAT_STRESS');
    expect(result.riskLevel).toBe('HIGH');
  });

  it('marks critical health for extreme deficits', () => {
    const result = evaluateCropCondition(makeState({ soilMoisture: 10, airTemperature: 27 }), tomato());
    expect(result.health).toBe('CRITICAL');
    expect(result.riskLevel).toBe('CRITICAL');
  });

  it('flags excess moisture risk when soil is wet and humid', () => {
    const result = evaluateCropCondition(makeState({ soilMoisture: 72, humidity: 88 }), tomato());
    expect(result.health).toBe('EXCESS_MOISTURE_RISK');
    expect(result.findings.some((f) => f.kind === 'EXCESS_MOISTURE')).toBe(true);
  });

  it('increases the stress index as conditions worsen', () => {
    const mild = evaluateCropCondition(makeState({ soilMoisture: 42 }), tomato()).stressIndex;
    const severe = evaluateCropCondition(makeState({ soilMoisture: 25, airTemperature: 34 }), tomato()).stressIndex;
    expect(severe).toBeGreaterThan(mild);
  });
});

describe('evaluateResourceRisks', () => {
  it('flags a nearly empty reservoir', () => {
    const findings = evaluateResourceRisks({ reservoirPercent: 10, irrigating: false, moisture: 50, moistureMax: 65 });
    expect(findings[0].level).toBe('CRITICAL');
  });

  it('flags irrigation running on saturated soil', () => {
    const findings = evaluateResourceRisks({ reservoirPercent: 80, irrigating: true, moisture: 70, moistureMax: 65 });
    expect(findings).toHaveLength(1);
  });
});

describe('estimateYieldKg', () => {
  it('reduces estimated yield as stress increases', () => {
    expect(estimateYieldKg('TOMATO', 6, 70)).toBeLessThan(estimateYieldKg('TOMATO', 6, 10));
  });

  it('scales with plot area', () => {
    expect(estimateYieldKg('RICE', 8, 0)).toBeGreaterThan(estimateYieldKg('RICE', 4, 0));
  });
});
