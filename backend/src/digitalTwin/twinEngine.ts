import {
  alertKey,
  diffAlerts,
  evaluateAbnormalSensorAlert,
  evaluatePlotAlerts,
  evaluateReservoirAlert
} from './alertRules';
import type { AlertCandidate } from './alertRules';
import { decideIrrigation, estimateIrrigation } from './irrigationLogic';
import { isAbnormalReading, PHYSICAL_LIMITS, readingStatus } from './readingStatus';
import { clamp, round } from './types';
import type {
  AlertSeverityValue,
  AlertTypeValue,
  CropProfile,
  Environment,
  IrrigationModeValue,
  PlotState,
  ReadingStatusValue,
  SensorKind
} from './types';
import type {
  Emitter,
  EnvironmentSnapshot,
  FarmMeta,
  FarmSummary,
  PlotMeta,
  PlotSnapshot,
  SensorSnapshot,
  SimulatorStatus,
  TickBatch,
  TwinPublicSnapshot,
  TwinStore,
  CropMeta
} from './engineTypes';
import { evaluateCropCondition } from '../prediction/riskEngine';
import type { CropCondition } from '../prediction/riskEngine';
import { estimateYieldKg } from '../prediction/yieldModel';
import { applyEnvironmentEvent, initialEnvironment, nextEnvironment } from '../simulator/environment';
import type { EnvironmentEvent, EnvironmentState } from '../simulator/environment';
import { applySensorNoise, stepPlotState } from '../simulator/physics';
import { defaultRng } from '../simulator/rng';
import type { Rng } from '../simulator/rng';
import { irrigationLevelToThreshold } from '../simulation/scenarioEngine';

export const VALID_SPEEDS = [1, 2, 5, 10];

const SUBSTEP_MINUTES = 5;
const HISTORY_INTERVAL_MINUTES = 15;
const SUPPRESS_MINUTES = 60;
const REFILL_L_PER_MIN = 10;
const BASE_POWER_KW = 0.6;
const PUMP_POWER_KW = 1.5;
const PRUNE_EVERY_TICKS = 200;
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const FAULT_PROBABILITY = 0.0002;
const MAX_CONSECUTIVE_FAILURES = 3;

const MANAGED_ALERT_TYPES = new Set<AlertTypeValue>([
  'LOW_SOIL_MOISTURE',
  'HIGH_TEMPERATURE',
  'HIGH_HUMIDITY',
  'LOW_WATER_RESERVE',
  'EXCESSIVE_WATER_USE',
  'CROP_STRESS',
  'ABNORMAL_SENSOR_READING'
]);

const SENSOR_LABELS: Record<SensorKind, string> = {
  SOIL_MOISTURE: 'Soil moisture',
  SOIL_TEMPERATURE: 'Soil temperature',
  AIR_TEMPERATURE: 'Air temperature',
  HUMIDITY: 'Humidity',
  RAINFALL: 'Rainfall',
  SOIL_PH: 'Soil pH',
  LIGHT_INTENSITY: 'Light intensity',
  WATER_LEVEL: 'Water level',
  ENERGY_CONSUMPTION: 'Energy consumption'
};

export class EngineError extends Error {
  public readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'EngineError';
    this.status = status;
  }
}

interface PlotOffset {
  temperatureDelta: number;
  humidityDelta: number;
  rainRateMmPerHour: number;
  remainingMinutes: number;
}

interface IrrigationRuntime {
  mode: IrrigationModeValue;
  threshold: number;
  irrigating: boolean;
  elapsedMinutes: number;
  targetMinutes: number | null;
  eventId: string | null;
  eventWaterL: number;
  waterUsedTotalL: number;
}

interface SensorRuntime {
  id: string;
  type: SensorKind;
  unit: string;
  normalMin: number;
  normalMax: number;
  lastValid: number | null;
  displayValue: number | null;
  status: ReadingStatusValue;
  sensorStatus: 'ACTIVE' | 'FAULT';
  timestamp: Date | null;
}

interface PlotRuntime {
  meta: PlotMeta;
  crop: CropMeta | null;
  profile: CropProfile;
  state: PlotState;
  condition: CropCondition;
  estimatedYieldKg: number;
  irrigation: IrrigationRuntime;
  sensors: SensorRuntime[];
  offset: PlotOffset | null;
}

interface InitialSnapshot {
  plots: Map<string, { state: PlotState; mode: IrrigationModeValue; threshold: number }>;
  reservoirPercent: number;
}

export interface EngineDeps {
  store: TwinStore;
  emitter: Emitter;
  tickIntervalMs: number;
  persistEveryTicks: number;
  rng?: Rng;
  now?: () => Date;
}

export interface ScenarioApplyInput {
  temperatureChange: number;
  rainfallChange: number;
  irrigationLevel: number;
  soilMoistureOverride: number | null;
  humidityChange: number;
}

export interface PlotModel {
  id: string;
  code: string;
  name: string;
  areaHa: number;
  state: PlotState;
  profile: CropProfile;
  mode: IrrigationModeValue;
  threshold: number;
}

export class TwinEngine {
  private readonly store: TwinStore;
  private readonly emitter: Emitter;
  private readonly rng: Rng;
  private readonly nowFn: () => Date;
  private readonly tickIntervalMs: number;
  private readonly persistEvery: number;

  private farm: FarmMeta | null = null;
  private plots = new Map<string, PlotRuntime>();
  private env: EnvironmentState = initialEnvironment(new Date());
  private simClock = new Date();
  private reservoirPercent = 80;
  private pumpsRunning = 0;
  private waterUsedTodayL = 0;
  private waterDayKey = '';
  private ready = false;
  private running = false;
  private faulted = false;
  private speed = 1;
  private timer: NodeJS.Timeout | null = null;
  private ticking = false;
  private tickCount = 0;
  private lastError: string | null = null;
  private consecutiveFailures = 0;
  private openAlerts = new Map<string, { id: string; severity: AlertSeverityValue }>();
  private suppressedUntil = new Map<string, number>();
  private faults = new Map<string, number>();
  private lastHistoryBucket = 0;
  private actingUserId: string | null = null;
  private initial: InitialSnapshot | null = null;
  private dirty = false;
  private pendingReadings: TickBatch['readings'] = [];

  constructor(deps: EngineDeps) {
    this.store = deps.store;
    this.emitter = deps.emitter;
    this.rng = deps.rng ?? defaultRng;
    this.nowFn = deps.now ?? (() => new Date());
    this.tickIntervalMs = deps.tickIntervalMs;
    this.persistEvery = Math.max(1, deps.persistEveryTicks);
  }

  async init(): Promise<boolean> {
    const snapshot = await this.store.loadSnapshot();
    if (!snapshot) return false;

    this.farm = snapshot.farm;
    this.reservoirPercent = snapshot.reservoirPercent;
    this.actingUserId = snapshot.actingUserId;
    this.simClock = new Date(Math.max(this.nowFn().getTime(), snapshot.latestReadingTime?.getTime() ?? 0));
    this.env = initialEnvironment(this.simClock);
    this.waterDayKey = this.dayKey(this.simClock);
    this.waterUsedTodayL = 0;
    this.plots.clear();

    for (const lp of snapshot.plots) {
      const condition = evaluateCropCondition(lp.state, lp.profile);
      this.plots.set(lp.meta.id, {
        meta: lp.meta,
        crop: lp.crop,
        profile: lp.profile,
        state: { ...lp.state },
        condition,
        estimatedYieldKg: estimateYieldKg(lp.profile.cropType, lp.meta.areaHa, condition.stressIndex),
        irrigation: {
          mode: lp.zone.mode,
          threshold: lp.zone.moistureThreshold,
          irrigating: false,
          elapsedMinutes: 0,
          targetMinutes: null,
          eventId: null,
          eventWaterL: 0,
          waterUsedTotalL: lp.zone.waterUsedTotalL
        },
        sensors: lp.sensors.map((s) => ({
          id: s.id,
          type: s.type,
          unit: s.unit,
          normalMin: s.normalMin,
          normalMax: s.normalMax,
          lastValid: s.lastValue,
          displayValue: s.lastValue,
          status: s.lastValue === null ? 'NORMAL' : readingStatus(s.lastValue, s.normalMin, s.normalMax),
          sensorStatus: 'ACTIVE',
          timestamp: snapshot.latestReadingTime
        })),
        offset: null
      });
    }

    this.openAlerts.clear();
    for (const alert of snapshot.openAlerts) {
      this.openAlerts.set(alertKey(alert.plotId, alert.type), { id: alert.id, severity: alert.severity });
    }
    this.suppressedUntil.clear();
    this.faults.clear();

    await this.store.closeStaleIrrigation(this.simClock);

    this.lastHistoryBucket = Math.floor(this.simClock.getTime() / (HISTORY_INTERVAL_MINUTES * 60000));
    this.initial = {
      plots: new Map(
        [...this.plots.values()].map((rt) => [
          rt.meta.id,
          { state: { ...rt.state }, mode: rt.irrigation.mode, threshold: rt.irrigation.threshold }
        ])
      ),
      reservoirPercent: this.reservoirPercent
    };
    this.ready = true;
    return true;
  }

  isReady(): boolean {
    return this.ready;
  }

  getSimTime(): Date {
    return new Date(this.simClock);
  }

  getActingUserId(): string | null {
    return this.actingUserId;
  }

  start(): void {
    this.assertReady();
    if (this.running) return;
    this.running = true;
    this.faulted = false;
    this.consecutiveFailures = 0;
    this.timer = setInterval(() => void this.tick(), this.tickIntervalMs);
    this.emitStatus();
  }

  pause(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.running = false;
    this.emitStatus();
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.running = false;
    if (this.ready) {
      try {
        await this.store.persistTick(this.buildBatch(this.simClock, false));
      } catch (err) {
        console.error('Final engine flush failed:', err instanceof Error ? err.message : err);
      }
    }
  }

  setSpeed(speed: number): void {
    if (!VALID_SPEEDS.includes(speed)) {
      throw new EngineError(400, `Speed must be one of ${VALID_SPEEDS.join(', ')}.`);
    }
    this.speed = speed;
    this.emitStatus();
  }

  async reset(): Promise<void> {
    this.assertReady();
    const wasRunning = this.running;
    this.pause();
    while (this.ticking) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const initial = this.initial;
    if (!initial) return;

    for (const rt of this.plots.values()) {
      if (rt.irrigation.irrigating) await this.endIrrigation(rt);
      const saved = initial.plots.get(rt.meta.id);
      if (saved) {
        rt.state = { ...saved.state };
        rt.irrigation.mode = saved.mode;
        rt.irrigation.threshold = saved.threshold;
        await this.store.saveZoneConfig(rt.meta.id, saved.mode, saved.threshold);
      }
      rt.offset = null;
    }
    for (const [key, value] of [...this.openAlerts.entries()]) {
      await this.store.resolveAlert(value.id, this.nowFn());
      this.openAlerts.delete(key);
    }
    this.suppressedUntil.clear();
    this.faults.clear();
    this.reservoirPercent = initial.reservoirPercent;
    this.simClock = this.nowFn();
    this.env = initialEnvironment(this.simClock);
    this.waterUsedTodayL = 0;
    this.waterDayKey = this.dayKey(this.simClock);
    this.lastHistoryBucket = Math.floor(this.simClock.getTime() / (HISTORY_INTERVAL_MINUTES * 60000));
    this.tickCount = 0;
    this.faulted = false;
    this.lastError = null;
    await this.store.deleteFutureReadings(this.simClock);
    await this.publishNow();
    this.emitter.emit('notification', { level: 'info', message: 'Simulator reset to its initial state.' });
    if (wasRunning) this.start();
    else this.emitStatus();
  }

  getStatus(): SimulatorStatus {
    return {
      state: this.faulted ? 'FAULT' : this.running ? 'RUNNING' : 'PAUSED',
      speed: this.speed,
      simTime: this.simClock.toISOString(),
      tickCount: this.tickCount,
      lastError: this.lastError,
      tickIntervalMs: this.tickIntervalMs
    };
  }

  async tick(): Promise<void> {
    if (!this.ready || this.ticking) return;
    this.ticking = true;
    try {
      for (let i = 0; i < this.speed; i++) {
        await this.substep(SUBSTEP_MINUTES);
      }
      this.tickCount += 1;
      await this.finalizeTick();
      this.consecutiveFailures = 0;
      this.lastError = null;
    } catch (err) {
      this.consecutiveFailures += 1;
      this.lastError = err instanceof Error ? err.message : 'Unknown simulator error';
      console.error('Simulator tick failed:', this.lastError);
      this.emitter.emit('notification', { level: 'error', message: `Simulator error: ${this.lastError}` });
      if (this.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        this.faulted = true;
        this.pause();
      } else {
        this.emitStatus();
      }
    } finally {
      this.ticking = false;
    }
  }

  getSnapshot(): TwinPublicSnapshot {
    this.assertReady();
    const plots = [...this.plots.values()].map((rt) => this.plotSnapshot(rt));
    return {
      simTime: this.simClock.toISOString(),
      serverTime: this.nowFn().toISOString(),
      farm: this.farmSummary(),
      plots,
      sensors: this.sensorSnapshots(),
      environment: this.environmentSnapshot(),
      simulator: this.getStatus()
    };
  }

  getPlot(plotId: string): PlotSnapshot {
    this.assertReady();
    return this.plotSnapshot(this.requirePlot(plotId));
  }

  getPlotModel(plotId: string): PlotModel {
    this.assertReady();
    const rt = this.requirePlot(plotId);
    return {
      id: rt.meta.id,
      code: rt.meta.code,
      name: rt.meta.name,
      areaHa: rt.meta.areaHa,
      state: { ...rt.state },
      profile: rt.profile,
      mode: rt.irrigation.mode,
      threshold: rt.irrigation.threshold
    };
  }

  async startManualIrrigation(plotId: string, durationMinutes: number, userId: string | null): Promise<{ durationMinutes: number; waterUsedL: number }> {
    this.assertReady();
    const rt = this.requirePlot(plotId);
    if (rt.irrigation.mode === 'OFF') {
      throw new EngineError(409, `Irrigation mode for ${rt.meta.name} is OFF. Switch to AUTO or MANUAL first.`);
    }
    if (rt.irrigation.irrigating) {
      throw new EngineError(409, `${rt.meta.name} is already being irrigated.`);
    }
    if (this.reservoirPercent < 5) {
      throw new EngineError(409, 'The water reservoir is nearly empty. Irrigation cannot start.');
    }
    await this.beginIrrigation(rt, 'MANUAL', durationMinutes, userId ?? this.actingUserId);
    this.emitter.emit('notification', {
      level: 'success',
      message: `Irrigation started for ${rt.meta.name} (${durationMinutes} min).`
    });
    await this.publishNow();
    return estimateIrrigation(durationMinutes);
  }

  async stopIrrigation(plotId: string): Promise<void> {
    this.assertReady();
    const rt = this.requirePlot(plotId);
    if (!rt.irrigation.irrigating) {
      throw new EngineError(409, `${rt.meta.name} is not being irrigated.`);
    }
    await this.endIrrigation(rt);
    this.emitter.emit('notification', { level: 'info', message: `Irrigation stopped for ${rt.meta.name}.` });
    await this.publishNow();
  }

  async setIrrigationMode(plotId: string, mode: IrrigationModeValue, threshold?: number): Promise<void> {
    this.assertReady();
    const rt = this.requirePlot(plotId);
    rt.irrigation.mode = mode;
    if (threshold !== undefined) rt.irrigation.threshold = threshold;
    if (mode === 'OFF' && rt.irrigation.irrigating) await this.endIrrigation(rt);
    await this.store.saveZoneConfig(rt.meta.id, rt.irrigation.mode, rt.irrigation.threshold);
    this.emitter.emit('notification', {
      level: 'info',
      message: `${rt.meta.name} irrigation mode set to ${mode}${threshold !== undefined ? ` (threshold ${threshold}%)` : ''}.`
    });
    await this.publishNow();
  }

  async applyEnvironmentEvent(event: EnvironmentEvent): Promise<void> {
    this.assertReady();
    this.env = applyEnvironmentEvent(this.env, event);
    const label = event.type === 'CLEAR' ? 'Weather events cleared.' : `${event.type === 'RAIN' ? 'Rain' : 'Heatwave'} event started.`;
    this.emitter.emit('notification', { level: 'info', message: label });
    this.emitter.emit('twin:update', this.getSnapshot());
  }

  async applyScenario(plotId: string, input: ScenarioApplyInput): Promise<void> {
    this.assertReady();
    const rt = this.requirePlot(plotId);

    if (input.soilMoistureOverride !== null) {
      rt.state = { ...rt.state, soilMoisture: clamp(input.soilMoistureOverride, 0, 100) };
    }

    if (input.irrigationLevel <= 0) {
      rt.irrigation.mode = 'OFF';
      if (rt.irrigation.irrigating) await this.endIrrigation(rt);
    } else {
      rt.irrigation.mode = 'AUTO';
      rt.irrigation.threshold = irrigationLevelToThreshold(input.irrigationLevel, rt.profile);
    }
    await this.store.saveZoneConfig(rt.meta.id, rt.irrigation.mode, rt.irrigation.threshold);

    const hasOffset = input.temperatureChange !== 0 || input.humidityChange !== 0 || input.rainfallChange > 0;
    rt.offset = hasOffset
      ? {
          temperatureDelta: input.temperatureChange,
          humidityDelta: input.humidityChange,
          rainRateMmPerHour: Math.max(0, input.rainfallChange) / 24,
          remainingMinutes: 24 * 60
        }
      : null;

    this.emitter.emit('notification', { level: 'success', message: `Scenario applied to ${rt.meta.name}.` });
    await this.publishNow();
  }

  injectSensorFault(sensorId: string, ticks = 4): void {
    this.assertReady();
    const found = [...this.plots.values()].some((rt) => rt.sensors.some((s) => s.id === sensorId));
    if (!found) throw new EngineError(404, 'Sensor not found.');
    this.faults.set(sensorId, Math.max(1, ticks));
    this.emitter.emit('notification', { level: 'warning', message: 'Sensor fault injected for demonstration.' });
  }

  notifyAlertResolved(alertId: string): void {
    for (const [key, value] of this.openAlerts.entries()) {
      if (value.id === alertId) {
        this.openAlerts.delete(key);
        this.suppressedUntil.set(key, this.simClock.getTime() + SUPPRESS_MINUTES * 60000);
      }
    }
  }

  notifyAlertAcknowledged(alertId: string): void {
    for (const value of this.openAlerts.values()) {
      if (value.id === alertId) return;
    }
  }

  private assertReady(): void {
    if (!this.ready) {
      throw new EngineError(503, 'The digital twin is not initialized (is the database reachable and seeded?).');
    }
  }

  private requirePlot(plotId: string): PlotRuntime {
    const rt = this.plots.get(plotId);
    if (!rt) throw new EngineError(404, 'Plot not found.');
    return rt;
  }

  private dayKey(date: Date): string {
    return date.toISOString().slice(0, 10);
  }

  private emitStatus(): void {
    this.emitter.emit('simulator:status', this.getStatus());
  }

  private plotEnvironment(rt: PlotRuntime): Environment {
    const o = rt.offset;
    return {
      temperature: this.env.temperature + (o?.temperatureDelta ?? 0),
      humidity: clamp(this.env.humidity + (o?.humidityDelta ?? 0), 5, 100),
      rainRateMmPerHour: this.env.rainRateMmPerHour + (o?.rainRateMmPerHour ?? 0),
      windSpeedKmh: this.env.windSpeedKmh,
      lightIntensity: this.env.lightIntensity
    };
  }

  private async beginIrrigation(
    rt: PlotRuntime,
    trigger: 'AUTO' | 'MANUAL' | 'SCENARIO',
    targetMinutes: number | null,
    userId: string | null
  ): Promise<void> {
    const eventId = await this.store.openIrrigationEvent({
      plotId: rt.meta.id,
      triggeredBy: trigger,
      startedAt: this.simClock,
      userId
    });
    const irr = rt.irrigation;
    irr.irrigating = true;
    irr.elapsedMinutes = 0;
    irr.targetMinutes = targetMinutes;
    irr.eventId = eventId;
    irr.eventWaterL = 0;
    this.dirty = true;
    this.emitter.emit('irrigation:started', {
      plotId: rt.meta.id,
      plotCode: rt.meta.code,
      trigger,
      targetMinutes
    });
    if (trigger === 'AUTO') {
      this.emitter.emit('notification', {
        level: 'info',
        message: `Auto irrigation started for ${rt.meta.name} (soil moisture ${round(rt.state.soilMoisture)}%).`
      });
    }
  }

  private async endIrrigation(rt: PlotRuntime): Promise<void> {
    const irr = rt.irrigation;
    if (!irr.irrigating) return;
    const eventId = irr.eventId;
    const duration = round(irr.elapsedMinutes, 1);
    const water = round(irr.eventWaterL, 1);
    irr.irrigating = false;
    irr.eventId = null;
    irr.targetMinutes = null;
    irr.elapsedMinutes = 0;
    irr.eventWaterL = 0;
    this.dirty = true;
    if (eventId) await this.store.closeIrrigationEvent(eventId, this.simClock, duration, water);
    this.emitter.emit('irrigation:stopped', {
      plotId: rt.meta.id,
      plotCode: rt.meta.code,
      durationMinutes: duration,
      waterUsedL: water
    });
  }

  private async substep(dtMinutes: number): Promise<void> {
    this.simClock = new Date(this.simClock.getTime() + dtMinutes * 60000);
    this.env = nextEnvironment(this.env, this.simClock, dtMinutes, this.rng);

    const dayKey = this.dayKey(this.simClock);
    if (dayKey !== this.waterDayKey) {
      this.waterDayKey = dayKey;
      this.waterUsedTodayL = 0;
    }

    const capacity = this.farm?.reservoirCapacityL ?? 60000;
    let waterDrawnL = 0;
    let pumps = 0;

    for (const rt of this.plots.values()) {
      const irr = rt.irrigation;
      const decision = decideIrrigation({
        mode: irr.mode,
        moisture: rt.state.soilMoisture,
        threshold: irr.threshold,
        moistureMax: rt.profile.moistureMax,
        irrigating: irr.irrigating,
        elapsedMinutes: irr.elapsedMinutes,
        targetMinutes: irr.targetMinutes,
        reservoirPercent: this.reservoirPercent
      });
      if (decision === 'START') await this.beginIrrigation(rt, 'AUTO', null, null);
      else if (decision === 'STOP') await this.endIrrigation(rt);

      let irrigationMinutes = 0;
      if (irr.irrigating) {
        irrigationMinutes =
          irr.targetMinutes !== null ? Math.min(dtMinutes, Math.max(0, irr.targetMinutes - irr.elapsedMinutes)) : dtMinutes;
        pumps += 1;
      }

      const step = stepPlotState(rt.state, this.plotEnvironment(rt), { dtMinutes, irrigationMinutes });
      rt.state = step.state;

      if (irr.irrigating) {
        irr.elapsedMinutes += irrigationMinutes;
        irr.eventWaterL += step.waterUsedL;
        irr.waterUsedTotalL += step.waterUsedL;
        waterDrawnL += step.waterUsedL;
        this.waterUsedTodayL += step.waterUsedL;
        if (irr.targetMinutes !== null && irr.elapsedMinutes >= irr.targetMinutes - 1e-9) {
          await this.endIrrigation(rt);
        }
      }

      if (rt.offset) {
        rt.offset.remainingMinutes -= dtMinutes;
        if (rt.offset.remainingMinutes <= 0) rt.offset = null;
      }
    }

    const refillL = REFILL_L_PER_MIN * dtMinutes;
    this.reservoirPercent = clamp(this.reservoirPercent + ((refillL - waterDrawnL) / capacity) * 100, 0, 100);
    this.pumpsRunning = pumps;
  }

  private refreshConditions(): void {
    for (const rt of this.plots.values()) {
      rt.condition = evaluateCropCondition(rt.state, rt.profile);
      rt.estimatedYieldKg = estimateYieldKg(rt.profile.cropType, rt.meta.areaHa, rt.condition.stressIndex);
    }
  }

  private trueSensorValue(type: SensorKind, rt: PlotRuntime): number {
    switch (type) {
      case 'SOIL_MOISTURE':
        return rt.state.soilMoisture;
      case 'SOIL_TEMPERATURE':
        return rt.state.soilTemperature;
      case 'AIR_TEMPERATURE':
        return rt.state.airTemperature;
      case 'HUMIDITY':
        return rt.state.humidity;
      case 'RAINFALL':
        return rt.state.rainRate;
      case 'SOIL_PH':
        return rt.state.soilPh;
      case 'LIGHT_INTENSITY':
        return rt.state.lightIntensity;
      case 'WATER_LEVEL':
        return this.reservoirPercent;
      case 'ENERGY_CONSUMPTION':
        return BASE_POWER_KW + PUMP_POWER_KW * this.pumpsRunning;
    }
  }

  private sampleSensors(): void {
    this.pendingReadings = [];
    for (const rt of this.plots.values()) {
      for (const sensor of rt.sensors) {
        const trueValue = this.trueSensorValue(sensor.type, rt);
        let value = applySensorNoise(sensor.type, trueValue, this.rng);

        let remaining = this.faults.get(sensor.id) ?? 0;
        if (remaining <= 0 && this.rng() < FAULT_PROBABILITY) remaining = 3;
        if (remaining > 0) {
          value = PHYSICAL_LIMITS[sensor.type][1] * 1.4 + 1;
          if (remaining - 1 > 0) this.faults.set(sensor.id, remaining - 1);
          else this.faults.delete(sensor.id);
        }

        sensor.timestamp = this.simClock;
        if (isAbnormalReading(sensor.type, value, sensor.lastValid)) {
          sensor.sensorStatus = 'FAULT';
          sensor.status = 'CRITICAL';
          sensor.displayValue = value;
        } else {
          sensor.sensorStatus = 'ACTIVE';
          sensor.lastValid = value;
          sensor.displayValue = value;
          sensor.status = readingStatus(value, sensor.normalMin, sensor.normalMax);
          this.pendingReadings.push({
            sensorId: sensor.id,
            value: round(value, 2),
            status: sensor.status,
            timestamp: this.simClock
          });
        }
      }
    }
  }

  private async reconcileAlerts(): Promise<void> {
    const desired: Array<{ plotId: string; candidate: AlertCandidate }> = [];
    const plotList = [...this.plots.values()];

    for (const rt of plotList) {
      const candidates = evaluatePlotAlerts({
        plotName: rt.meta.name,
        state: rt.state,
        profile: rt.profile,
        irrigating: rt.irrigation.irrigating
      });
      for (const candidate of candidates) desired.push({ plotId: rt.meta.id, candidate });

      const faulty = rt.sensors.find((s) => s.sensorStatus === 'FAULT');
      if (faulty && faulty.displayValue !== null) {
        desired.push({
          plotId: rt.meta.id,
          candidate: evaluateAbnormalSensorAlert(rt.meta.name, SENSOR_LABELS[faulty.type], faulty.displayValue)
        });
      }
    }

    if (plotList.length > 0) {
      const reservoirAlert = evaluateReservoirAlert(this.reservoirPercent, plotList[0].meta.name);
      if (reservoirAlert) desired.push({ plotId: plotList[0].meta.id, candidate: reservoirAlert });
    }

    const nowMs = this.simClock.getTime();
    const suppressed = new Set<string>();
    for (const [key, until] of this.suppressedUntil.entries()) {
      if (until > nowMs) suppressed.add(key);
      else this.suppressedUntil.delete(key);
    }

    const diff = diffAlerts(desired, new Set(this.openAlerts.keys()), suppressed, MANAGED_ALERT_TYPES);

    for (const { plotId, candidate } of diff.toCreate) {
      const id = await this.store.createAlert({ plotId, candidate, createdAt: this.simClock });
      this.openAlerts.set(alertKey(plotId, candidate.type), { id, severity: candidate.severity });
      this.dirty = true;
      const rt = this.plots.get(plotId);
      this.emitter.emit('alert:created', {
        id,
        plotId,
        plotCode: rt?.meta.code ?? '',
        severity: candidate.severity,
        type: candidate.type,
        message: candidate.message,
        value: candidate.value,
        createdAt: this.simClock.toISOString()
      });
    }

    for (const key of diff.toResolveKeys) {
      const entry = this.openAlerts.get(key);
      if (!entry) continue;
      await this.store.resolveAlert(entry.id, this.simClock);
      this.openAlerts.delete(key);
      this.dirty = true;
      this.emitter.emit('alert:resolved', { id: entry.id, plotId: key.split(':')[0], auto: true });
    }
  }

  private buildBatch(at: Date, includeHistory: boolean): TickBatch {
    const plots = [...this.plots.values()];
    return {
      at,
      twinStates: plots.map((rt) => ({
        plotId: rt.meta.id,
        state: rt.state,
        irrigationStatus: rt.irrigation.irrigating ? 'IRRIGATING' : 'OFF',
        cropHealth: rt.condition.health,
        riskLevel: rt.condition.riskLevel,
        stressIndex: rt.condition.stressIndex
      })),
      sensorValues: plots.flatMap((rt) =>
        rt.sensors
          .filter((s) => s.lastValid !== null)
          .map((s) => ({
            sensorId: s.id,
            value: round(s.lastValid as number, 2),
            status: s.sensorStatus,
            at
          }))
      ),
      readings: includeHistory ? this.pendingReadings : [],
      crops: plots
        .filter((rt) => rt.crop !== null)
        .map((rt) => ({
          cropId: (rt.crop as CropMeta).id,
          healthStatus: rt.condition.health,
          estimatedYieldKg: rt.estimatedYieldKg
        })),
      zones: plots.map((rt) => ({
        plotId: rt.meta.id,
        isIrrigating: rt.irrigation.irrigating,
        waterUsedTotalL: round(rt.irrigation.waterUsedTotalL, 1)
      })),
      weather: includeHistory
        ? {
            temperature: round(this.env.temperature, 1),
            humidity: round(this.env.humidity, 1),
            rainfall: round(this.env.rainRateMmPerHour, 2),
            windSpeedKmh: round(this.env.windSpeedKmh, 1),
            lightIntensity: round(this.env.lightIntensity, 1),
            timestamp: at
          }
        : null
    };
  }

  private async finalizeTick(): Promise<void> {
    this.refreshConditions();
    this.sampleSensors();
    await this.reconcileAlerts();

    const bucket = Math.floor(this.simClock.getTime() / (HISTORY_INTERVAL_MINUTES * 60000));
    const historyDue = bucket > this.lastHistoryBucket;
    if (historyDue) this.lastHistoryBucket = bucket;

    if (this.dirty || historyDue || this.tickCount % this.persistEvery === 0) {
      await this.store.persistTick(this.buildBatch(this.simClock, historyDue));
      this.dirty = false;
    }
    if (this.tickCount % PRUNE_EVERY_TICKS === 0) {
      await this.store.pruneHistory(new Date(this.simClock.getTime() - RETENTION_MS));
    }

    this.emitter.emit('twin:update', this.getSnapshot());
  }

  private async publishNow(): Promise<void> {
    this.refreshConditions();
    this.sampleSensors();
    await this.reconcileAlerts();
    await this.store.persistTick(this.buildBatch(this.simClock, false));
    this.dirty = false;
    this.emitter.emit('twin:update', this.getSnapshot());
  }

  private plotSnapshot(rt: PlotRuntime): PlotSnapshot {
    const prefix = `${rt.meta.id}:`;
    let alertCount = 0;
    let top: AlertSeverityValue | null = null;
    const rank: Record<AlertSeverityValue, number> = { INFO: 0, WARNING: 1, CRITICAL: 2 };
    for (const [key, value] of this.openAlerts.entries()) {
      if (!key.startsWith(prefix)) continue;
      alertCount += 1;
      if (top === null || rank[value.severity] > rank[top]) top = value.severity;
    }
    return {
      id: rt.meta.id,
      code: rt.meta.code,
      name: rt.meta.name,
      areaHa: rt.meta.areaHa,
      soilType: rt.meta.soilType,
      rowIndex: rt.meta.rowIndex,
      colIndex: rt.meta.colIndex,
      crop: rt.crop
        ? {
            id: rt.crop.id,
            cropType: rt.crop.cropType,
            growthStage: rt.crop.growthStage,
            plantingDate: rt.crop.plantingDate.toISOString(),
            expectedHarvestDate: rt.crop.expectedHarvestDate.toISOString(),
            waterRequirementMm: rt.profile.waterRequirementMm,
            tempMin: rt.profile.tempMin,
            tempMax: rt.profile.tempMax,
            moistureMin: rt.profile.moistureMin,
            moistureMax: rt.profile.moistureMax,
            healthStatus: rt.condition.health,
            estimatedYieldKg: rt.estimatedYieldKg
          }
        : null,
      state: {
        soilMoisture: round(rt.state.soilMoisture, 1),
        soilTemperature: round(rt.state.soilTemperature, 1),
        soilPh: round(rt.state.soilPh, 2),
        airTemperature: round(rt.state.airTemperature, 1),
        humidity: round(rt.state.humidity, 1),
        rainfall: round(rt.state.rainRate, 2),
        recentRainfallMm: round(rt.state.recentRainfallMm, 1),
        lightIntensity: round(rt.state.lightIntensity, 1),
        stressIndex: rt.condition.stressIndex,
        irrigationStatus: rt.irrigation.irrigating ? 'IRRIGATING' : 'OFF',
        cropHealth: rt.condition.health,
        riskLevel: rt.condition.riskLevel,
        updatedAt: this.simClock.toISOString()
      },
      irrigation: {
        mode: rt.irrigation.mode,
        moistureThreshold: rt.irrigation.threshold,
        isIrrigating: rt.irrigation.irrigating,
        waterUsedTotalL: round(rt.irrigation.waterUsedTotalL, 0),
        elapsedMinutes: round(rt.irrigation.elapsedMinutes, 1),
        targetMinutes: rt.irrigation.targetMinutes
      },
      findings: rt.condition.findings,
      alertCount,
      topAlertSeverity: top,
      microclimateOffsetActive: rt.offset !== null
    };
  }

  private sensorSnapshots(): SensorSnapshot[] {
    const result: SensorSnapshot[] = [];
    for (const rt of this.plots.values()) {
      for (const s of rt.sensors) {
        result.push({
          id: s.id,
          plotId: rt.meta.id,
          plotCode: rt.meta.code,
          plotName: rt.meta.name,
          type: s.type,
          unit: s.unit,
          value: s.displayValue === null ? null : round(s.displayValue, 2),
          normalMin: s.normalMin,
          normalMax: s.normalMax,
          status: s.status,
          sensorStatus: s.sensorStatus,
          timestamp: s.timestamp ? s.timestamp.toISOString() : null
        });
      }
    }
    return result;
  }

  private environmentSnapshot(): EnvironmentSnapshot {
    return {
      temperature: round(this.env.temperature, 1),
      humidity: round(this.env.humidity, 1),
      rainRateMmPerHour: round(this.env.rainRateMmPerHour, 2),
      windSpeedKmh: round(this.env.windSpeedKmh, 1),
      lightIntensity: round(this.env.lightIntensity, 1),
      rainRemainingMin: round(this.env.rainRemainingMin, 0),
      heatwaveRemainingMin: round(this.env.heatwaveRemainingMin, 0)
    };
  }

  private farmSummary(): FarmSummary {
    const farm = this.farm as FarmMeta;
    const plots = [...this.plots.values()];
    const sensors = plots.flatMap((rt) => rt.sensors);
    const activeSensors = sensors.filter((s) => s.sensorStatus === 'ACTIVE').length;

    const worstRisk = plots.reduce((worst, rt) => {
      const order = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
      return order.indexOf(rt.condition.riskLevel) > order.indexOf(worst) ? rt.condition.riskLevel : worst;
    }, 'LOW' as string);

    const inRange = plots.filter(
      (rt) => rt.state.soilMoisture >= rt.profile.moistureMin && rt.state.soilMoisture <= rt.profile.moistureMax
    ).length;
    const inRangeRatio = plots.length ? inRange / plots.length : 1;
    const meanStress = plots.length ? plots.reduce((sum, rt) => sum + rt.condition.stressIndex, 0) / plots.length : 0;

    const modes = new Set(plots.map((rt) => rt.irrigation.mode));
    const irrigationMode: FarmSummary['irrigationMode'] = modes.size === 1 ? ([...modes][0] as FarmSummary['irrigationMode']) : 'MIXED';

    return {
      id: farm.id,
      name: farm.name,
      location: farm.location,
      totalAreaHa: farm.totalAreaHa,
      plotCount: plots.length,
      healthyCrops: plots.filter((rt) => rt.condition.health === 'HEALTHY').length,
      activeAlerts: this.openAlerts.size,
      waterUsedTodayL: round(this.waterUsedTodayL, 0),
      reservoirPercent: round(this.reservoirPercent, 1),
      reservoirCapacityL: farm.reservoirCapacityL,
      sensorConnectivityPercent: sensors.length ? round((activeSensors / sensors.length) * 100, 0) : 0,
      overallCondition: worstRisk === 'LOW' ? 'HEALTHY' : worstRisk === 'MEDIUM' ? 'ATTENTION' : 'CRITICAL',
      soilCondition: inRangeRatio >= 0.8 ? 'GOOD' : inRangeRatio >= 0.5 ? 'FAIR' : 'POOR',
      cropStress: meanStress < 20 ? 'LOW' : meanStress < 50 ? 'MODERATE' : 'HIGH',
      irrigationMode
    };
  }
}
