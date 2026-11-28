import { describe, it, expect } from 'vitest';
import { EngineError, TwinEngine } from './twinEngine';
import { FakeEmitter, FakeStore, setup, ticks } from './testSupport';

describe('TwinEngine initialization', () => {
  it('reports not ready when there is no farm in the database', async () => {
    const engine = new TwinEngine({
      store: new FakeStore(null),
      emitter: new FakeEmitter(),
      tickIntervalMs: 1000,
      persistEveryTicks: 1
    });
    expect(await engine.init()).toBe(false);
    expect(() => engine.getSnapshot()).toThrow(EngineError);
    try {
      engine.getSnapshot();
    } catch (err) {
      expect((err as EngineError).status).toBe(503);
    }
  });

  it('exposes plots, sensors, environment and a farm summary', async () => {
    const { engine } = await setup();
    const snap = engine.getSnapshot();
    expect(snap.plots).toHaveLength(2);
    expect(snap.sensors.length).toBe(7 + 2 + 7);
    expect(snap.farm.plotCount).toBe(2);
    expect(snap.simulator.state).toBe('PAUSED');
  });
});

describe('TwinEngine simulation behavior', () => {
  it('advances simulated time and gradually lowers soil moisture', async () => {
    const { engine } = await setup({ modeB: 'MANUAL' });
    const before = engine.getPlot('plot-B').state.soilMoisture;
    const startTime = engine.getSimTime().getTime();
    await ticks(engine, 20);
    const after = engine.getPlot('plot-B').state.soilMoisture;
    expect(after).toBeLessThan(before);
    expect(before - after).toBeLessThan(10);
    expect(engine.getSimTime().getTime() - startTime).toBe(20 * 5 * 60000);
  });

  it('advances faster at higher speed', async () => {
    const { engine } = await setup({ speed: 10 });
    const start = engine.getSimTime().getTime();
    await engine.tick();
    expect(engine.getSimTime().getTime() - start).toBe(50 * 60000);
  });

  it('rejects invalid simulator speeds', async () => {
    const { engine } = await setup();
    expect(() => engine.setSpeed(3)).toThrow(EngineError);
  });

  it('broadcasts a twin update on every tick', async () => {
    const { engine, emitter } = await setup();
    await ticks(engine, 3);
    expect(emitter.of('twin:update')).toHaveLength(3);
  });

  it('increases soil moisture when a rain event occurs', async () => {
    const dry = await setup();
    const wet = await setup();
    await wet.engine.applyEnvironmentEvent({ type: 'RAIN', durationMinutes: 240, intensityMmPerHour: 10 });
    await ticks(dry.engine, 12);
    await ticks(wet.engine, 12);
    expect(wet.engine.getPlot('plot-B').state.soilMoisture).toBeGreaterThan(dry.engine.getPlot('plot-B').state.soilMoisture);
  });

  it('persists readings to history only at 15-minute simulated boundaries', async () => {
    const { engine, store } = await setup();
    await ticks(engine, 3);
    const withReadings = store.batches.filter((b) => b.readings.length > 0);
    expect(withReadings.length).toBe(1);
    expect(withReadings[0].weather).not.toBeNull();
  });

  it('persists less often when configured', async () => {
    const { engine, store } = await setup({ persistEvery: 5 });
    await ticks(engine, 4);
    expect(store.batches.length).toBeLessThanOrEqual(2);
  });
});

describe('TwinEngine irrigation', () => {
  it('starts AUTO irrigation below the threshold, raises moisture, then stops and records the event', async () => {
    const { engine, store, emitter } = await setup({ plotB: { soilMoisture: 38 }, modeB: 'AUTO' });
    await engine.tick();
    expect(engine.getPlot('plot-B').irrigation.isIrrigating).toBe(true);
    expect(store.events[0]).toMatchObject({ plotId: 'plot-B', trigger: 'AUTO', open: true });
    expect(emitter.of('irrigation:started')).toHaveLength(1);

    const start = engine.getPlot('plot-B').state.soilMoisture;
    await ticks(engine, 6);
    expect(engine.getPlot('plot-B').state.soilMoisture).toBeGreaterThan(start);

    await ticks(engine, 20);
    expect(engine.getPlot('plot-B').irrigation.isIrrigating).toBe(false);
    expect(store.events[0].open).toBe(false);
    expect(store.events[0].waterUsedL).toBeGreaterThan(0);
    expect(emitter.of('irrigation:stopped').length).toBeGreaterThanOrEqual(1);
  });

  it('runs a manual cycle for the requested duration and uses 15 L per minute', async () => {
    const { engine, store } = await setup({ modeB: 'MANUAL', plotB: { soilMoisture: 40 } });
    const estimate = await engine.startManualIrrigation('plot-B', 12, 'user-1');
    expect(estimate).toEqual({ durationMinutes: 12, waterUsedL: 180 });
    expect(engine.getPlot('plot-B').state.irrigationStatus).toBe('IRRIGATING');
    expect(store.events[0].trigger).toBe('MANUAL');

    await ticks(engine, 4);
    expect(engine.getPlot('plot-B').irrigation.isIrrigating).toBe(false);
    expect(store.events[0].open).toBe(false);
    expect(store.events[0].durationMinutes).toBeCloseTo(12, 1);
    expect(store.events[0].waterUsedL).toBeCloseTo(180, 0);
    expect(engine.getPlot('plot-B').irrigation.waterUsedTotalL).toBeCloseTo(180, 0);
    expect(engine.getPlot('plot-B').state.soilMoisture).toBeGreaterThan(44);
  });

  it('draws water from the reservoir and counts daily usage', async () => {
    const { engine } = await setup();
    const before = engine.getSnapshot().farm.reservoirPercent;
    await engine.startManualIrrigation('plot-B', 30, null);
    await ticks(engine, 8);
    const farm = engine.getSnapshot().farm;
    expect(farm.waterUsedTodayL).toBeGreaterThan(300);
    expect(farm.reservoirPercent).toBeLessThan(before);
  });

  it('refuses manual irrigation when mode is OFF or a cycle is already running', async () => {
    const { engine } = await setup({ modeB: 'OFF' });
    await expect(engine.startManualIrrigation('plot-B', 10, null)).rejects.toMatchObject({ status: 409 });

    await engine.setIrrigationMode('plot-B', 'MANUAL');
    await engine.startManualIrrigation('plot-B', 10, null);
    await expect(engine.startManualIrrigation('plot-B', 10, null)).rejects.toMatchObject({ status: 409 });
  });

  it('stops irrigation immediately when the mode is switched to OFF', async () => {
    const { engine, store } = await setup();
    await engine.startManualIrrigation('plot-B', 30, null);
    await engine.setIrrigationMode('plot-B', 'OFF');
    expect(engine.getPlot('plot-B').irrigation.isIrrigating).toBe(false);
    expect(store.events[0].open).toBe(false);
    expect(store.zoneConfigs.at(-1)).toMatchObject({ plotId: 'plot-B', mode: 'OFF' });
  });

  it('throws 404 for unknown plots', async () => {
    const { engine } = await setup();
    await expect(engine.startManualIrrigation('nope', 10, null)).rejects.toMatchObject({ status: 404 });
    expect(() => engine.getPlot('nope')).toThrow(EngineError);
  });
});

describe('TwinEngine alerts', () => {
  it('creates a low soil moisture alert once, without duplicating it on later ticks', async () => {
    const { engine, store, emitter } = await setup({ plotB: { soilMoisture: 36 }, modeB: 'MANUAL' });
    await ticks(engine, 6);
    const lowMoisture = store.alerts.filter((a) => a.candidate.type === 'LOW_SOIL_MOISTURE');
    expect(lowMoisture).toHaveLength(1);
    expect(lowMoisture[0].plotId).toBe('plot-B');
    expect(emitter.of('alert:created').some((a) => a.type === 'LOW_SOIL_MOISTURE')).toBe(true);
    expect(engine.getPlot('plot-B').alertCount).toBeGreaterThanOrEqual(1);
    expect(engine.getSnapshot().farm.activeAlerts).toBeGreaterThanOrEqual(1);
  });

  it('auto-resolves the alert once irrigation brings moisture back into range', async () => {
    const { engine, store, emitter } = await setup({ plotB: { soilMoisture: 36 }, modeB: 'MANUAL' });
    await ticks(engine, 2);
    await engine.startManualIrrigation('plot-B', 30, null);
    await ticks(engine, 8);
    const alert = store.alerts.find((a) => a.candidate.type === 'LOW_SOIL_MOISTURE');
    expect(alert?.resolved).toBe(true);
    expect(emitter.of('alert:resolved').length).toBeGreaterThanOrEqual(1);
  });

  it('does not immediately recreate an alert that an operator resolved manually', async () => {
    const { engine, store } = await setup({ plotB: { soilMoisture: 36 }, modeB: 'MANUAL' });
    await ticks(engine, 2);
    const alert = store.alerts.find((a) => a.candidate.type === 'LOW_SOIL_MOISTURE')!;
    engine.notifyAlertResolved(alert.id);
    await ticks(engine, 4);
    expect(store.alerts.filter((a) => a.candidate.type === 'LOW_SOIL_MOISTURE')).toHaveLength(1);
  });

  it('creates a high temperature alert during a heatwave', async () => {
    const { engine, store } = await setup({ plotB: { airTemperature: 31 } });
    await engine.applyEnvironmentEvent({ type: 'HEATWAVE', durationMinutes: 600, deltaC: 12 });
    await ticks(engine, 40);
    expect(store.alerts.some((a) => a.candidate.type === 'HIGH_TEMPERATURE')).toBe(true);
  });
});

describe('TwinEngine sensors', () => {
  it('rejects an injected abnormal reading, flags the sensor and raises an alert', async () => {
    const { engine, store } = await setup();
    await engine.tick();
    engine.injectSensorFault('s-B-SOIL_MOISTURE', 2);
    await engine.tick();

    const sensor = engine.getSnapshot().sensors.find((s) => s.id === 's-B-SOIL_MOISTURE')!;
    expect(sensor.sensorStatus).toBe('FAULT');
    expect(sensor.value).toBeGreaterThan(100);
    expect(engine.getPlot('plot-B').state.soilMoisture).toBeLessThan(100);
    expect(store.alerts.some((a) => a.candidate.type === 'ABNORMAL_SENSOR_READING')).toBe(true);
    expect(engine.getSnapshot().farm.sensorConnectivityPercent).toBeLessThan(100);

    const lastBatch = store.batches.at(-1)!;
    expect(lastBatch.readings.find((r) => r.sensorId === 's-B-SOIL_MOISTURE')).toBeUndefined();

    await ticks(engine, 3);
    const recovered = engine.getSnapshot().sensors.find((s) => s.id === 's-B-SOIL_MOISTURE')!;
    expect(recovered.sensorStatus).toBe('ACTIVE');
    expect(store.alerts.find((a) => a.candidate.type === 'ABNORMAL_SENSOR_READING')?.resolved).toBe(true);
  });

  it('throws 404 when injecting a fault into an unknown sensor', async () => {
    const { engine } = await setup();
    expect(() => engine.injectSensorFault('missing')).toThrow(EngineError);
  });

  it('keeps sensor values within the normal range for healthy plots', async () => {
    const { engine } = await setup();
    await ticks(engine, 3);
    const moisture = engine.getSnapshot().sensors.find((s) => s.id === 's-A-SOIL_MOISTURE')!;
    expect(moisture.status).toBe('NORMAL');
  });
});

describe('TwinEngine scenario application and reset', () => {
  it('applies a scenario to the live twin: moisture override, irrigation plan and microclimate offset', async () => {
    const { engine, store } = await setup();
    await engine.applyScenario('plot-B', {
      temperatureChange: 4,
      rainfallChange: 0,
      irrigationLevel: 70,
      soilMoistureOverride: 30,
      humidityChange: 0
    });
    const plotB = engine.getPlot('plot-B');
    expect(plotB.state.soilMoisture).toBeCloseTo(30, 0);
    expect(plotB.irrigation.mode).toBe('AUTO');
    expect(plotB.irrigation.moistureThreshold).toBeGreaterThan(45);
    expect(plotB.microclimateOffsetActive).toBe(true);
    expect(store.zoneConfigs.at(-1)).toMatchObject({ plotId: 'plot-B', mode: 'AUTO' });
  });

  it('turns irrigation OFF when the scenario irrigation level is zero', async () => {
    const { engine } = await setup();
    await engine.applyScenario('plot-B', {
      temperatureChange: 0,
      rainfallChange: 0,
      irrigationLevel: 0,
      soilMoistureOverride: null,
      humidityChange: 0
    });
    expect(engine.getPlot('plot-B').irrigation.mode).toBe('OFF');
  });

  it('restores the initial state on reset and clears open alerts', async () => {
    const { engine, store } = await setup({ plotB: { soilMoisture: 36 }, modeB: 'MANUAL' });
    await ticks(engine, 15);
    expect(engine.getPlot('plot-B').state.soilMoisture).not.toBeCloseTo(36, 0);
    await engine.reset();
    expect(engine.getPlot('plot-B').state.soilMoisture).toBeCloseTo(36, 0);
    expect(store.deletedFuture).toBe(1);
    expect(store.alerts[0].resolved).toBe(true);
  });
});

describe('TwinEngine failure handling', () => {
  it('records the error and keeps going after a single failed tick', async () => {
    const { engine, store, emitter } = await setup();
    store.failPersist = true;
    await engine.tick();
    expect(engine.getStatus().lastError).toContain('database unavailable');
    expect(emitter.of('notification').some((n) => n.level === 'error')).toBe(true);
    store.failPersist = false;
    await engine.tick();
    expect(engine.getStatus().lastError).toBeNull();
  });

  it('pauses into a FAULT state after repeated failures', async () => {
    const { engine, store } = await setup();
    engine.start();
    store.failPersist = true;
    await ticks(engine, 3);
    expect(engine.getStatus().state).toBe('FAULT');
    engine.pause();
  });

  it('reports RUNNING after start and PAUSED after pause', async () => {
    const { engine } = await setup();
    engine.start();
    expect(engine.getStatus().state).toBe('RUNNING');
    engine.pause();
    expect(engine.getStatus().state).toBe('PAUSED');
  });
});
