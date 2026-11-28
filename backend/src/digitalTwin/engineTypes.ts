import type { AlertCandidate } from './alertRules';
import type {
  AlertSeverityValue,
  AlertTypeValue,
  CropKind,
  CropProfile,
  HealthState,
  IrrigationModeValue,
  IrrigationStatusValue,
  PlotState,
  ReadingStatusValue,
  RiskLevelValue,
  SensorKind
} from './types';
import type { RiskFinding } from '../prediction/riskEngine';

export interface FarmMeta {
  id: string;
  name: string;
  location: string;
  totalAreaHa: number;
  reservoirCapacityL: number;
}

export interface PlotMeta {
  id: string;
  code: string;
  name: string;
  areaHa: number;
  soilType: string;
  rowIndex: number;
  colIndex: number;
}

export interface CropMeta {
  id: string;
  cropType: CropKind;
  growthStage: string;
  plantingDate: Date;
  expectedHarvestDate: Date;
}

export interface SensorMeta {
  id: string;
  type: SensorKind;
  unit: string;
  normalMin: number;
  normalMax: number;
  lastValue: number | null;
}

export interface ZoneMeta {
  mode: IrrigationModeValue;
  moistureThreshold: number;
  waterUsedTotalL: number;
}

export interface LoadedPlot {
  meta: PlotMeta;
  crop: CropMeta | null;
  profile: CropProfile;
  state: PlotState;
  zone: ZoneMeta;
  sensors: SensorMeta[];
}

export interface OpenAlertRef {
  id: string;
  plotId: string;
  type: AlertTypeValue;
  severity: AlertSeverityValue;
}

export interface TwinSnapshot {
  farm: FarmMeta;
  plots: LoadedPlot[];
  openAlerts: OpenAlertRef[];
  latestReadingTime: Date | null;
  reservoirPercent: number;
  actingUserId: string | null;
}

export interface TickBatch {
  at: Date;
  twinStates: Array<{
    plotId: string;
    state: PlotState;
    irrigationStatus: IrrigationStatusValue;
    cropHealth: HealthState;
    riskLevel: RiskLevelValue;
    stressIndex: number;
  }>;
  sensorValues: Array<{ sensorId: string; value: number; status: 'ACTIVE' | 'FAULT'; at: Date }>;
  readings: Array<{ sensorId: string; value: number; status: ReadingStatusValue; timestamp: Date }>;
  crops: Array<{ cropId: string; healthStatus: HealthState; estimatedYieldKg: number }>;
  zones: Array<{ plotId: string; isIrrigating: boolean; waterUsedTotalL: number }>;
  weather: {
    temperature: number;
    humidity: number;
    rainfall: number;
    windSpeedKmh: number;
    lightIntensity: number;
    timestamp: Date;
  } | null;
}

export interface TwinStore {
  loadSnapshot(): Promise<TwinSnapshot | null>;
  persistTick(batch: TickBatch): Promise<void>;
  createAlert(input: { plotId: string; candidate: AlertCandidate; createdAt: Date }): Promise<string>;
  resolveAlert(alertId: string, resolvedAt: Date): Promise<void>;
  openIrrigationEvent(input: {
    plotId: string;
    triggeredBy: 'AUTO' | 'MANUAL' | 'SCENARIO';
    startedAt: Date;
    userId: string | null;
  }): Promise<string>;
  closeIrrigationEvent(eventId: string, endedAt: Date, durationMinutes: number, waterUsedL: number): Promise<void>;
  closeStaleIrrigation(at: Date): Promise<void>;
  saveZoneConfig(plotId: string, mode: IrrigationModeValue, moistureThreshold: number): Promise<void>;
  pruneHistory(before: Date): Promise<void>;
  deleteFutureReadings(after: Date): Promise<void>;
}

export interface Emitter {
  emit(event: string, payload: unknown): void;
}

export type SimulatorState = 'RUNNING' | 'PAUSED' | 'FAULT';

export interface SimulatorStatus {
  state: SimulatorState;
  speed: number;
  simTime: string;
  tickCount: number;
  lastError: string | null;
  tickIntervalMs: number;
}

export interface PlotSnapshot {
  id: string;
  code: string;
  name: string;
  areaHa: number;
  soilType: string;
  rowIndex: number;
  colIndex: number;
  crop: {
    id: string;
    cropType: CropKind;
    growthStage: string;
    plantingDate: string;
    expectedHarvestDate: string;
    waterRequirementMm: number;
    tempMin: number;
    tempMax: number;
    moistureMin: number;
    moistureMax: number;
    healthStatus: HealthState;
    estimatedYieldKg: number;
  } | null;
  state: {
    soilMoisture: number;
    soilTemperature: number;
    soilPh: number;
    airTemperature: number;
    humidity: number;
    rainfall: number;
    recentRainfallMm: number;
    lightIntensity: number;
    stressIndex: number;
    irrigationStatus: IrrigationStatusValue;
    cropHealth: HealthState;
    riskLevel: RiskLevelValue;
    updatedAt: string;
  };
  irrigation: {
    mode: IrrigationModeValue;
    moistureThreshold: number;
    isIrrigating: boolean;
    waterUsedTotalL: number;
    elapsedMinutes: number;
    targetMinutes: number | null;
  };
  findings: RiskFinding[];
  alertCount: number;
  topAlertSeverity: AlertSeverityValue | null;
  microclimateOffsetActive: boolean;
}

export interface SensorSnapshot {
  id: string;
  plotId: string;
  plotCode: string;
  plotName: string;
  type: SensorKind;
  unit: string;
  value: number | null;
  normalMin: number;
  normalMax: number;
  status: ReadingStatusValue;
  sensorStatus: 'ACTIVE' | 'FAULT';
  timestamp: string | null;
}

export interface EnvironmentSnapshot {
  temperature: number;
  humidity: number;
  rainRateMmPerHour: number;
  windSpeedKmh: number;
  lightIntensity: number;
  rainRemainingMin: number;
  heatwaveRemainingMin: number;
}

export interface FarmSummary {
  id: string;
  name: string;
  location: string;
  totalAreaHa: number;
  plotCount: number;
  healthyCrops: number;
  activeAlerts: number;
  waterUsedTodayL: number;
  reservoirPercent: number;
  reservoirCapacityL: number;
  sensorConnectivityPercent: number;
  overallCondition: 'HEALTHY' | 'ATTENTION' | 'CRITICAL';
  soilCondition: 'GOOD' | 'FAIR' | 'POOR';
  cropStress: 'LOW' | 'MODERATE' | 'HIGH';
  irrigationMode: 'AUTO' | 'MANUAL' | 'OFF' | 'MIXED';
}

export interface TwinPublicSnapshot {
  simTime: string;
  serverTime: string;
  farm: FarmSummary;
  plots: PlotSnapshot[];
  sensors: SensorSnapshot[];
  environment: EnvironmentSnapshot;
  simulator: SimulatorStatus;
}
