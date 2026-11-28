import { describe, it, expect } from 'vitest';
import {
  IRRIGATION_FLOW_L_PER_MIN,
  IRRIGATION_MOISTURE_GAIN_PER_MIN,
  applySensorNoise,
  evaporationLossPerHour,
  stepPlotState
} from './physics';
import { createSeededRng } from './rng';
import { makeEnv, makeState } from '../digitalTwin/testFixtures';

describe('evaporationLossPerHour', () => {
  it('is higher at high temperature than at low temperature', () => {
    expect(evaporationLossPerHour(36, 60, 55)).toBeGreaterThan(evaporationLossPerHour(22, 60, 55));
  });

  it('is lower when humidity is high', () => {
    expect(evaporationLossPerHour(30, 60, 90)).toBeLessThan(evaporationLossPerHour(30, 60, 40));
  });

  it('never drops below the minimum floor', () => {
    expect(evaporationLossPerHour(5, 0, 100)).toBeGreaterThanOrEqual(0.15);
  });
});

describe('stepPlotState', () => {
  it('slowly decreases soil moisture without irrigation or rain', () => {
    let state = makeState({ soilMoisture: 60 });
    const env = makeEnv({ temperature: 30 });
    for (let i = 0; i < 12; i++) {
      state = stepPlotState(state, env, { dtMinutes: 5, irrigationMinutes: 0 }).state;
    }
    expect(state.soilMoisture).toBeLessThan(60);
    expect(state.soilMoisture).toBeGreaterThan(55);
  });

  it('increases soil moisture while irrigating, by roughly minutes times the gain', () => {
    const state = makeState({ soilMoisture: 40 });
    const result = stepPlotState(state, makeEnv(), { dtMinutes: 10, irrigationMinutes: 10 });
    expect(result.state.soilMoisture).toBeGreaterThan(40 + 10 * IRRIGATION_MOISTURE_GAIN_PER_MIN - 3);
    expect(result.waterUsedL).toBe(10 * IRRIGATION_FLOW_L_PER_MIN);
  });

  it('increases soil moisture and recent rainfall during rain', () => {
    const state = makeState({ soilMoisture: 40, recentRainfallMm: 0 });
    const dry = stepPlotState(state, makeEnv(), { dtMinutes: 30, irrigationMinutes: 0 }).state;
    const rainy = stepPlotState(state, makeEnv({ rainRateMmPerHour: 8 }), { dtMinutes: 30, irrigationMinutes: 0 }).state;
    expect(rainy.soilMoisture).toBeGreaterThan(dry.soilMoisture);
    expect(rainy.recentRainfallMm).toBeGreaterThan(0);
  });

  it('keeps soil moisture within 0-100 and drains saturated soil', () => {
    let state = makeState({ soilMoisture: 99 });
    for (let i = 0; i < 20; i++) {
      state = stepPlotState(state, makeEnv({ rainRateMmPerHour: 20 }), { dtMinutes: 15, irrigationMinutes: 15 }).state;
    }
    expect(state.soilMoisture).toBeLessThanOrEqual(100);
    expect(state.soilMoisture).toBeGreaterThanOrEqual(0);

    let dry = makeState({ soilMoisture: 1 });
    for (let i = 0; i < 50; i++) {
      dry = stepPlotState(dry, makeEnv({ temperature: 40 }), { dtMinutes: 30, irrigationMinutes: 0 }).state;
    }
    expect(dry.soilMoisture).toBeGreaterThanOrEqual(0);
  });

  it('lets air temperature drift toward the environment temperature gradually', () => {
    const state = makeState({ airTemperature: 25 });
    const next = stepPlotState(state, makeEnv({ temperature: 35 }), { dtMinutes: 5, irrigationMinutes: 0 }).state;
    expect(next.airTemperature).toBeGreaterThan(25);
    expect(next.airTemperature).toBeLessThan(30);
  });

  it('does not mutate its input state', () => {
    const state = Object.freeze(makeState());
    expect(() => stepPlotState(state, makeEnv(), { dtMinutes: 5, irrigationMinutes: 2 })).not.toThrow();
  });
});

describe('applySensorNoise', () => {
  it('stays within the configured amplitude and is deterministic for a seed', () => {
    const a = applySensorNoise('SOIL_MOISTURE', 50, createSeededRng(7));
    const b = applySensorNoise('SOIL_MOISTURE', 50, createSeededRng(7));
    expect(a).toBe(b);
    expect(Math.abs(a - 50)).toBeLessThanOrEqual(0.25);
  });

  it('never produces a value below the physical minimum, even for a zero reading', () => {
    const rng = createSeededRng(99);
    for (let i = 0; i < 2000; i++) {
      expect(applySensorNoise('RAINFALL', 0, rng)).toBeGreaterThanOrEqual(0);
      expect(applySensorNoise('LIGHT_INTENSITY', 0, rng)).toBeGreaterThanOrEqual(0);
      expect(applySensorNoise('SOIL_MOISTURE', 100, rng)).toBeLessThanOrEqual(100);
    }
  });
});
