import { describe, it, expect } from 'vitest';
import { applyEnvironmentEvent, initialEnvironment, localHour, nextEnvironment } from './environment';
import { createSeededRng } from './rng';

function atLocalHour(hour: number): Date {
  const utc = (hour - 5.5 + 24) % 24;
  return new Date(Date.UTC(2026, 5, 10, Math.floor(utc), Math.round((utc % 1) * 60)));
}

describe('environment', () => {
  it('converts simulated time to local hour', () => {
    expect(localHour(atLocalHour(15))).toBeCloseTo(15, 1);
  });

  it('has no sunlight at night and strong light at midday', () => {
    expect(initialEnvironment(atLocalHour(2)).lightIntensity).toBe(0);
    expect(initialEnvironment(atLocalHour(12)).lightIntensity).toBeGreaterThan(80);
  });

  it('is warmer in the afternoon than before dawn', () => {
    expect(initialEnvironment(atLocalHour(15)).temperature).toBeGreaterThan(initialEnvironment(atLocalHour(4)).temperature);
  });

  it('is reproducible with a seeded random generator', () => {
    const run = () => {
      let env = initialEnvironment(atLocalHour(8));
      const rng = createSeededRng(42);
      for (let i = 0; i < 50; i++) env = nextEnvironment(env, atLocalHour(8 + i / 10), 5, rng);
      return env;
    };
    expect(run()).toEqual(run());
  });

  it('changes gradually between steps', () => {
    const rng = createSeededRng(3);
    const env = initialEnvironment(atLocalHour(10));
    const next = nextEnvironment(env, atLocalHour(10.1), 5, rng);
    expect(Math.abs(next.temperature - env.temperature)).toBeLessThan(2);
  });

  it('applies a rain event and expires it', () => {
    const rng = createSeededRng(5);
    let env = applyEnvironmentEvent(initialEnvironment(atLocalHour(12)), { type: 'RAIN', durationMinutes: 20, intensityMmPerHour: 10 });
    expect(env.rainRemainingMin).toBe(20);
    for (let i = 0; i < 5; i++) env = nextEnvironment(env, atLocalHour(12 + i / 12), 5, rng);
    expect(env.rainRemainingMin).toBe(0);
  });

  it('reduces light and raises humidity while raining', () => {
    const rng = createSeededRng(9);
    const clear = initialEnvironment(atLocalHour(12));
    let rainy = applyEnvironmentEvent(clear, { type: 'RAIN', durationMinutes: 120, intensityMmPerHour: 8 });
    let dry = clear;
    for (let i = 0; i < 6; i++) {
      rainy = nextEnvironment(rainy, atLocalHour(12 + i / 12), 5, createSeededRng(i + 100));
      dry = nextEnvironment({ ...dry, rainRemainingMin: 0 }, atLocalHour(12 + i / 12), 5, createSeededRng(i + 100));
    }
    void rng;
    expect(rainy.lightIntensity).toBeLessThan(dry.lightIntensity);
    expect(rainy.humidity).toBeGreaterThan(dry.humidity);
  });

  it('raises temperature during a heatwave and CLEAR removes events', () => {
    let hot = applyEnvironmentEvent(initialEnvironment(atLocalHour(12)), { type: 'HEATWAVE', durationMinutes: 240, deltaC: 8 });
    let normal = initialEnvironment(atLocalHour(12));
    for (let i = 0; i < 12; i++) {
      hot = nextEnvironment(hot, atLocalHour(12 + i / 12), 5, createSeededRng(i + 1));
      normal = nextEnvironment(normal, atLocalHour(12 + i / 12), 5, createSeededRng(i + 1));
    }
    expect(hot.temperature).toBeGreaterThan(normal.temperature + 2);
    const cleared = applyEnvironmentEvent(hot, { type: 'CLEAR' });
    expect(cleared.heatwaveRemainingMin).toBe(0);
    expect(cleared.rainRemainingMin).toBe(0);
  });
});
