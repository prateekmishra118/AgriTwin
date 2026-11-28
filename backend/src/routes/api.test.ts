import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';

const fake = vi.hoisted(() => {
  const sims = new Map<string, Record<string, any>>();
  let simCounter = 0;
  const alert: Record<string, any> = {
    id: 'alert-1',
    plotId: 'plot-B',
    severity: 'WARNING',
    type: 'LOW_SOIL_MOISTURE',
    message: 'Soil moisture in Plot B is low.',
    cause: 'Below preferred range',
    trigger: 'Soil moisture < 45%',
    value: 38,
    status: 'ACTIVE',
    createdAt: new Date('2026-06-10T04:00:00Z'),
    acknowledgedAt: null,
    resolvedAt: null,
    plot: { id: 'plot-B', code: 'B', name: 'Plot B' },
    recommendations: [{ id: 'r1', title: 'Increase irrigation', description: 'd', action: 'a' }]
  };

  const prisma = {
    simulation: {
      create: async ({ data }: { data: Record<string, any> }) => {
        simCounter += 1;
        const sim = {
          id: `sim-${simCounter}`,
          status: 'DRAFT',
          impactReasons: [],
          recommendedAction: null,
          createdAt: new Date(),
          ranAt: null,
          appliedAt: null,
          plot: { code: 'B', name: 'Plot B' },
          results: [] as any[],
          ...data
        };
        sims.set(sim.id, sim);
        return sim;
      },
      findUnique: async ({ where }: { where: { id: string } }) => sims.get(where.id) ?? null,
      findMany: async () => [...sims.values()],
      update: async ({ where, data }: { where: { id: string }; data: Record<string, any> }) => {
        const sim = sims.get(where.id) as Record<string, any>;
        Object.assign(sim, data);
        return sim;
      }
    },
    simulationResult: {
      deleteMany: async ({ where }: { where: { simulationId: string } }) => {
        const sim = sims.get(where.simulationId);
        if (sim) sim.results = [];
        return { count: 0 };
      },
      createMany: async ({ data }: { data: Array<Record<string, any>> }) => {
        const sim = sims.get(data[0].simulationId) as Record<string, any>;
        sim.results = data.map((d) => ({ ...d }));
        return { count: data.length };
      }
    },
    $transaction: async (ops: Array<Promise<unknown>>) => Promise.all(ops),
    user: { findFirst: async () => ({ id: 'user-1' }) },
    weatherReading: { findMany: async () => [] },
    farm: { findFirst: async () => ({ id: 'farm-1' }) },
    irrigationEvent: { findMany: async () => [] },
    recommendation: { findMany: async () => [] },
    alert: {
      findMany: async ({ where }: { where?: Record<string, any> } = {}) => (where?.id?.not === alert.id ? [] : [alert]),
      count: async () => 1,
      groupBy: async () => [{ severity: 'WARNING', _count: { _all: 1 } }],
      findUnique: async ({ where }: { where: { id: string } }) => (where.id === alert.id ? alert : null),
      update: async ({ data }: { data: Record<string, any> }) => Object.assign(alert, data)
    }
  };

  return { prisma };
});

vi.mock('../database/prisma', () => ({
  prisma: fake.prisma,
  testDatabaseConnection: async () => true,
  disconnectDatabase: async () => {}
}));

vi.mock('../digitalTwin/engineInstance', async () => {
  const { setup } = await import('../digitalTwin/testSupport');
  const { engine } = await setup({ plotB: { soilMoisture: 38 }, modeB: 'MANUAL' });
  return { twinEngine: engine };
});

import { createApp } from '../app';

const app = createApp();

describe('health and routing', () => {
  it('reports API, database and digital twin status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.database).toBe('connected');
    expect(res.body.data.digitalTwin).toBe('initialized');
  });

  it('returns JSON (never HTML) for unknown API routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.body.success).toBe(false);
  });
});

describe('digital twin read endpoints', () => {
  it('returns the full twin state with plots, sensors and simulator status', async () => {
    const res = await request(app).get('/api/digital-twin/state');
    expect(res.status).toBe(200);
    expect(res.body.data.plots).toHaveLength(2);
    expect(res.body.data.sensors.length).toBeGreaterThan(10);
    expect(res.body.data.simulator.state).toBe('PAUSED');
    expect(res.body.data.farm.plotCount).toBe(2);
  });

  it('lists plots with live state and risk findings', async () => {
    const res = await request(app).get('/api/plots');
    expect(res.status).toBe(200);
    const plotB = res.body.data.find((p: { code: string }) => p.code === 'B');
    expect(plotB.state.soilMoisture).toBeCloseTo(38, 0);
    expect(plotB.findings.some((f: { kind: string }) => f.kind === 'WATER_STRESS')).toBe(true);
  });

  it('returns plot detail with sensors, alerts and irrigation events', async () => {
    const res = await request(app).get('/api/plots/plot-B');
    expect(res.status).toBe(200);
    expect(res.body.data.plot.code).toBe('B');
    expect(res.body.data.sensors.every((s: { plotId: string }) => s.plotId === 'plot-B')).toBe(true);
    expect(res.body.data.alerts).toBeDefined();
  });

  it('returns 404 for an unknown plot', async () => {
    const res = await request(app).get('/api/plots/nope');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  it('filters sensors and validates query parameters', async () => {
    const ok = await request(app).get('/api/sensors?plotId=plot-B&type=SOIL_MOISTURE');
    expect(ok.status).toBe(200);
    expect(ok.body.data).toHaveLength(1);

    const bad = await request(app).get('/api/sensors?type=NOT_A_TYPE');
    expect(bad.status).toBe(400);
    expect(bad.body.errors[0].field).toBe('type');
  });

  it('lists crops with a model-based disclaimer', async () => {
    const res = await request(app).get('/api/crops');
    expect(res.status).toBe(200);
    expect(res.body.data.crops).toHaveLength(2);
    expect(res.body.data.disclaimer).toContain('not guaranteed');
  });

  it('validates analytics and readings queries before touching the database', async () => {
    expect((await request(app).get('/api/analytics?range=99y')).status).toBe(400);
    expect((await request(app).get('/api/sensors/readings')).status).toBe(400);
  });
});

describe('irrigation endpoints', () => {
  it('rejects invalid irrigation commands', async () => {
    const res = await request(app).post('/api/irrigation').send({ action: 'EXPLODE', plotId: 'plot-B' });
    expect(res.status).toBe(400);
    const tooLong = await request(app).post('/api/irrigation').send({ action: 'START', plotId: 'plot-B', durationMinutes: 999 });
    expect(tooLong.status).toBe(400);
  });

  it('estimates duration and water usage', async () => {
    const res = await request(app).get('/api/irrigation/estimate?minutes=12');
    expect(res.body.data).toEqual({ durationMinutes: 12, waterUsedL: 180 });
  });

  it('starts a manual cycle, reports it as active, and refuses a second concurrent cycle', async () => {
    const start = await request(app).post('/api/irrigation').send({ action: 'START', plotId: 'plot-B', durationMinutes: 12 });
    expect(start.status).toBe(200);
    expect(start.body.data.estimate).toEqual({ durationMinutes: 12, waterUsedL: 180 });
    expect(start.body.data.plot.irrigation.isIrrigating).toBe(true);

    const overview = await request(app).get('/api/irrigation');
    expect(overview.body.data.zones.find((z: { plotCode: string }) => z.plotCode === 'B').status).toBe('IRRIGATING');

    const again = await request(app).post('/api/irrigation').send({ action: 'START', plotId: 'plot-B', durationMinutes: 5 });
    expect(again.status).toBe(409);

    const stop = await request(app).post('/api/irrigation').send({ action: 'STOP', plotId: 'plot-B' });
    expect(stop.status).toBe(200);
    expect(stop.body.data.plot.irrigation.isIrrigating).toBe(false);
  });

  it('refuses manual irrigation while the zone is OFF, and supports changing the mode', async () => {
    const off = await request(app).post('/api/irrigation').send({ action: 'SET_MODE', plotId: 'plot-A', mode: 'OFF' });
    expect(off.status).toBe(200);
    const blocked = await request(app).post('/api/irrigation').send({ action: 'START', plotId: 'plot-A', durationMinutes: 10 });
    expect(blocked.status).toBe(409);
  });
});

describe('simulator and weather controls', () => {
  it('validates simulator speed', async () => {
    expect((await request(app).post('/api/simulator/speed').send({ speed: 50 })).status).toBe(400);
    expect((await request(app).post('/api/simulator/speed').send({ speed: 3 })).status).toBe(400);
    const ok = await request(app).post('/api/simulator/speed').send({ speed: 5 });
    expect(ok.status).toBe(200);
    expect(ok.body.data.speed).toBe(5);
    await request(app).post('/api/simulator/speed').send({ speed: 1 });
  });

  it('starts and pauses the simulator', async () => {
    const start = await request(app).post('/api/simulator/start');
    expect(start.body.data.state).toBe('RUNNING');
    const pause = await request(app).post('/api/simulator/pause');
    expect(pause.body.data.state).toBe('PAUSED');
  });

  it('triggers a rain event that affects the environment, and rejects unknown events', async () => {
    const res = await request(app).post('/api/weather/events').send({ type: 'RAIN', durationMinutes: 60, intensityMmPerHour: 8 });
    expect(res.status).toBe(200);
    expect(res.body.data.rainRemainingMin).toBeGreaterThan(0);
    expect((await request(app).post('/api/weather/events').send({ type: 'METEOR' })).status).toBe(400);
  });
});

describe('Simulation Lab', () => {
  const scenario = { plotId: 'plot-B', name: 'Hot, low irrigation', temperatureChange: 3, irrigationLevel: 80, soilMoistureOverride: 30 };

  it('provides defaults for the scenario controls', async () => {
    const res = await request(app).get('/api/simulations/context?plotId=plot-B');
    expect(res.status).toBe(200);
    expect(res.body.data.defaultIrrigationLevel).toBe(20);
    expect(res.body.data.preferred.moistureMin).toBe(45);
  });

  it('validates scenario parameters', async () => {
    expect((await request(app).post('/api/simulations').send({ ...scenario, irrigationLevel: 500 })).status).toBe(400);
    expect((await request(app).post('/api/simulations').send({ ...scenario, plotId: 'nope' })).status).toBe(404);
  });

  it('runs a scenario WITHOUT changing the real digital twin, and only applies it after explicit confirmation', async () => {
    const created = await request(app).post('/api/simulations').send(scenario);
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('DRAFT');
    const id = created.body.data.id;

    const before = (await request(app).get('/api/plots/plot-B')).body.data.plot;

    const run = await request(app).post(`/api/simulations/${id}/run`);
    expect(run.status).toBe(200);
    expect(run.body.data.status).toBe('RUN');
    expect(run.body.data.metrics).toHaveLength(6);
    expect(run.body.data.impactReasons.length).toBeGreaterThan(1);
    expect(run.body.data.recommendedAction).toBeTruthy();
    expect(run.body.data.disclaimer).toContain('model-based');

    const after = (await request(app).get('/api/plots/plot-B')).body.data.plot;
    expect(after.state.soilMoisture).toBe(before.state.soilMoisture);
    expect(after.irrigation.mode).toBe(before.irrigation.mode);
    expect(after.irrigation.moistureThreshold).toBe(before.irrigation.moistureThreshold);
    expect(after.microclimateOffsetActive).toBe(false);

    const noConfirm = await request(app).post(`/api/simulations/${id}/apply`).send({});
    expect(noConfirm.status).toBe(400);
    const falseConfirm = await request(app).post(`/api/simulations/${id}/apply`).send({ confirm: false });
    expect(falseConfirm.status).toBe(400);
    expect((await request(app).get('/api/plots/plot-B')).body.data.plot.state.soilMoisture).toBe(before.state.soilMoisture);

    const applied = await request(app).post(`/api/simulations/${id}/apply`).send({ confirm: true });
    expect(applied.status).toBe(200);
    expect(applied.body.data.status).toBe('APPLIED');

    const live = (await request(app).get('/api/plots/plot-B')).body.data.plot;
    expect(live.state.soilMoisture).toBeCloseTo(30, 0);
    expect(live.irrigation.mode).toBe('AUTO');
    expect(live.microclimateOffsetActive).toBe(true);

    const reapply = await request(app).post(`/api/simulations/${id}/apply`).send({ confirm: true });
    expect(reapply.status).toBe(409);
    const rerun = await request(app).post(`/api/simulations/${id}/run`);
    expect(rerun.status).toBe(409);
  });

  it('refuses to apply a scenario that has not been run', async () => {
    const created = await request(app).post('/api/simulations').send(scenario);
    const res = await request(app).post(`/api/simulations/${created.body.data.id}/apply`).send({ confirm: true });
    expect(res.status).toBe(409);
  });
});

describe('alert endpoints', () => {
  it('lists alerts with counts and validates query parameters', async () => {
    const res = await request(app).get('/api/alerts?status=OPEN&severity=WARNING');
    expect(res.status).toBe(200);
    expect(res.body.data.items[0].plot.code).toBe('B');
    expect(res.body.data.counts.warning).toBe(1);
    expect((await request(app).get('/api/alerts?pageSize=1')).status).toBe(400);
  });

  it('returns alert detail with cause, trigger, recommendation, history and current readings', async () => {
    const res = await request(app).get('/api/alerts/alert-1');
    expect(res.status).toBe(200);
    expect(res.body.data.cause).toBe('Below preferred range');
    expect(res.body.data.recommendations).toHaveLength(1);
    expect(res.body.data.currentReadings.soilMoisture).toBeLessThan(45);
  });

  it('acknowledges then resolves an alert, and rejects invalid transitions', async () => {
    const ack = await request(app).post('/api/alerts/alert-1/acknowledge');
    expect(ack.status).toBe(200);
    expect(ack.body.data.status).toBe('ACKNOWLEDGED');
    expect(ack.body.data.acknowledgedAt).toBeTruthy();

    const resolved = await request(app).post('/api/alerts/alert-1/resolve');
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.status).toBe('RESOLVED');

    expect((await request(app).post('/api/alerts/alert-1/acknowledge')).status).toBe(409);
    expect((await request(app).get('/api/alerts/missing')).status).toBe(404);
    expect((await request(app).post('/api/alerts/missing/resolve')).status).toBe(404);
  });
});
