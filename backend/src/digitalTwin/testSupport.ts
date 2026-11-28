import { TwinEngine } from './twinEngine';
import type { Emitter, LoadedPlot, SensorMeta, TickBatch, TwinSnapshot, TwinStore } from './engineTypes';
import type { AlertCandidate } from './alertRules';
import { PLOT_SENSOR_TYPES, UTILITY_SENSOR_TYPES, profileFor, sensorDefinition } from './cropProfiles';
import type { CropKind, IrrigationModeValue, PlotState } from './types';
import { createSeededRng } from '../simulator/rng';

export class FakeStore implements TwinStore {
  snapshot: TwinSnapshot | null;
  batches: TickBatch[] = [];
  alerts: Array<{ id: string; plotId: string; candidate: AlertCandidate; resolved: boolean }> = [];
  events: Array<{ id: string; plotId: string; trigger: string; open: boolean; durationMinutes?: number; waterUsedL?: number }> = [];
  zoneConfigs: Array<{ plotId: string; mode: IrrigationModeValue; threshold: number }> = [];
  failPersist = false;
  deletedFuture = 0;

  constructor(snapshot: TwinSnapshot | null) {
    this.snapshot = snapshot;
  }

  async loadSnapshot() {
    return this.snapshot;
  }
  async persistTick(batch: TickBatch) {
    if (this.failPersist) throw new Error('database unavailable');
    this.batches.push(batch);
  }
  async createAlert(input: { plotId: string; candidate: AlertCandidate }) {
    const id = `alert-${this.alerts.length + 1}`;
    this.alerts.push({ id, plotId: input.plotId, candidate: input.candidate, resolved: false });
    return id;
  }
  async resolveAlert(alertId: string) {
    const a = this.alerts.find((x) => x.id === alertId);
    if (a) a.resolved = true;
  }
  async openIrrigationEvent(input: { plotId: string; triggeredBy: string }) {
    const id = `event-${this.events.length + 1}`;
    this.events.push({ id, plotId: input.plotId, trigger: input.triggeredBy, open: true });
    return id;
  }
  async closeIrrigationEvent(eventId: string, _endedAt: Date, durationMinutes: number, waterUsedL: number) {
    const e = this.events.find((x) => x.id === eventId);
    if (e) {
      e.open = false;
      e.durationMinutes = durationMinutes;
      e.waterUsedL = waterUsedL;
    }
  }
  async closeStaleIrrigation() {}
  async saveZoneConfig(plotId: string, mode: IrrigationModeValue, threshold: number) {
    this.zoneConfigs.push({ plotId, mode, threshold });
  }
  async pruneHistory() {}
  async deleteFutureReadings() {
    this.deletedFuture += 1;
  }
}

export class FakeEmitter implements Emitter {
  events: Array<{ event: string; payload: unknown }> = [];
  emit(event: string, payload: unknown) {
    this.events.push({ event, payload });
  }
  of(event: string) {
    return this.events.filter((e) => e.event === event).map((e) => e.payload as Record<string, unknown>);
  }
}

function plot(code: string, crop: CropKind, row: number, col: number, state: Partial<PlotState>, mode: IrrigationModeValue, withUtilities = false): LoadedPlot {
  const profile = profileFor(crop);
  const types = withUtilities ? [...PLOT_SENSOR_TYPES, ...UTILITY_SENSOR_TYPES] : PLOT_SENSOR_TYPES;
  const full: PlotState = {
    soilMoisture: 55,
    soilTemperature: 24,
    soilPh: 6.5,
    airTemperature: 26,
    humidity: 60,
    rainRate: 0,
    recentRainfallMm: 5,
    lightIntensity: 55,
    ...state
  };
  const sensors: SensorMeta[] = types.map((type) => {
    const def = sensorDefinition(type, profile);
    return { id: `s-${code}-${type}`, type, unit: def.unit, normalMin: def.normalMin, normalMax: def.normalMax, lastValue: null };
  });
  return {
    meta: { id: `plot-${code}`, code, name: `Plot ${code}`, areaHa: 6, soilType: 'Loam', rowIndex: row, colIndex: col },
    crop: {
      id: `crop-${code}`,
      cropType: crop,
      growthStage: 'VEGETATIVE',
      plantingDate: new Date('2026-04-20T00:00:00Z'),
      expectedHarvestDate: new Date('2026-08-20T00:00:00Z')
    },
    profile,
    state: full,
    zone: { mode, moistureThreshold: profile.moistureMin, waterUsedTotalL: 0 },
    sensors
  };
}

interface Options {
  plotA?: Partial<PlotState>;
  plotB?: Partial<PlotState>;
  modeA?: IrrigationModeValue;
  modeB?: IrrigationModeValue;
  speed?: number;
  persistEvery?: number;
}

export async function setup(options: Options = {}) {
  const snapshot: TwinSnapshot = {
    farm: { id: 'farm-1', name: 'Test Farm', location: 'Nashik', totalAreaHa: 20, reservoirCapacityL: 60000 },
    plots: [
      plot('A', 'RICE', 0, 0, { soilMoisture: 72, ...options.plotA }, options.modeA ?? 'MANUAL', true),
      plot('B', 'TOMATO', 0, 1, { soilMoisture: 56, ...options.plotB }, options.modeB ?? 'MANUAL')
    ],
    openAlerts: [],
    latestReadingTime: null,
    reservoirPercent: 80,
    actingUserId: 'user-1'
  };
  const store = new FakeStore(snapshot);
  const emitter = new FakeEmitter();
  const engine = new TwinEngine({
    store,
    emitter,
    tickIntervalMs: 3000,
    persistEveryTicks: options.persistEvery ?? 1,
    rng: createSeededRng(11),
    now: () => new Date('2026-06-10T04:00:00Z')
  });
  await engine.init();
  if (options.speed) engine.setSpeed(options.speed);
  return { engine, store, emitter };
}

export const ticks = async (engine: TwinEngine, n: number) => {
  for (let i = 0; i < n; i++) await engine.tick();
};

