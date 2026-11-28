import { describe, it, expect } from 'vitest';
import { defaultIrrigationLevel, irrigationLevelToThreshold, runScenario } from './scenarioEngine';
import type { ScenarioContext, ScenarioParams } from './scenarioEngine';
import { makeState, tomato } from '../digitalTwin/testFixtures';

function context(overrides: Partial<ScenarioContext> = {}): ScenarioContext {
  return {
    state: makeState({ soilMoisture: 55, airTemperature: 28 }),
    profile: tomato(),
    areaHa: 6,
    defaultIrrigationLevel: 50,
    expectedRainfallMm: 4,
    horizonHours: 24,
    ...overrides
  };
}

const noChange: ScenarioParams = {
  temperatureChange: 0,
  rainfallChange: 0,
  irrigationLevel: 50,
  soilMoistureOverride: null,
  humidityChange: 0
};

const metric = (outcome: ReturnType<typeof runScenario>, name: string) => outcome.metrics.find((m) => m.metric === name)!;

describe('runScenario', () => {
  it('matches the baseline exactly when no parameter changes', () => {
    const outcome = runScenario(context(), noChange);
    for (const m of outcome.metrics) {
      expect(m.simulated).toBe(m.baseline);
    }
    expect(outcome.impactReasons[0]).toContain('No scenario parameter differs');
  });

  it('projects lower soil moisture when temperature rises', () => {
    const outcome = runScenario(context(), { ...noChange, temperatureChange: 6 });
    const m = metric(outcome, 'Soil Moisture');
    expect(m.simulated).toBeLessThan(m.baseline);
    expect(outcome.impactReasons.join(' ')).toContain('increases evapotranspiration');
  });

  it('projects lower soil moisture when rainfall is reduced', () => {
    const outcome = runScenario(context({ expectedRainfallMm: 15 }), { ...noChange, rainfallChange: -15 });
    const m = metric(outcome, 'Soil Moisture');
    expect(m.simulated).toBeLessThan(m.baseline);
    expect(outcome.impactReasons.join(' ')).toContain('Reduced rainfall');
  });

  it('reduces water usage but raises stress when irrigation is cut in hot conditions', () => {
    const outcome = runScenario(context(), { ...noChange, temperatureChange: 7, irrigationLevel: 0 });
    expect(metric(outcome, 'Water Usage').simulated).toBeLessThan(metric(outcome, 'Water Usage').baseline);
    expect(metric(outcome, 'Crop Stress').simulated).toBeGreaterThan(metric(outcome, 'Crop Stress').baseline);
    expect(outcome.impactReasons.join(' ')).toContain('decreases water consumption but increases water-stress risk');
  });

  it('recommends more irrigation when the scenario leaves the crop water-stressed', () => {
    const outcome = runScenario(context(), { ...noChange, temperatureChange: 5, irrigationLevel: 0 });
    expect(outcome.recommendedIrrigationLevel).not.toBeNull();
    expect(outcome.recommendedIrrigationLevel!).toBeGreaterThan(0);
    expect(outcome.recommendedAction).toContain('Increase irrigation');
  });

  it('applies the soil moisture override as the starting point', () => {
    const outcome = runScenario(context(), { ...noChange, soilMoistureOverride: 25 });
    expect(metric(outcome, 'Soil Moisture').simulated).toBeLessThan(metric(outcome, 'Soil Moisture').baseline);
    expect(outcome.impactReasons.join(' ')).toContain('starts from a soil moisture of 25%');
  });

  it('never mutates the live state passed in', () => {
    const state = Object.freeze(makeState());
    const ctx = context({ state });
    expect(() => runScenario(ctx, { ...noChange, temperatureChange: 5, irrigationLevel: 80 })).not.toThrow();
    expect(state.soilMoisture).toBe(55);
  });

  it('reports risk as a labelled ordinal metric', () => {
    const outcome = runScenario(context(), { ...noChange, temperatureChange: 8, irrigationLevel: 0 });
    const risk = metric(outcome, 'Risk');
    expect(risk.simulatedLabel).toMatch(/LOW|MEDIUM|HIGH|CRITICAL/);
    expect(risk.simulated).toBeGreaterThanOrEqual(risk.baseline);
  });
});

describe('scenario helpers', () => {
  it('derives a default irrigation level from the irrigation mode', () => {
    expect(defaultIrrigationLevel('AUTO')).toBeGreaterThan(defaultIrrigationLevel('MANUAL'));
    expect(defaultIrrigationLevel('OFF')).toBe(0);
  });

  it('maps a higher irrigation level to a higher moisture threshold', () => {
    expect(irrigationLevelToThreshold(80, tomato())).toBeGreaterThan(irrigationLevelToThreshold(20, tomato()));
  });
});
