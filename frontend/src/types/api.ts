export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type HealthState = 'HEALTHY' | 'WATER_STRESS' | 'HEAT_STRESS' | 'EXCESS_MOISTURE_RISK' | 'CRITICAL';
export type IrrigationMode = 'OFF' | 'AUTO' | 'MANUAL';
export type AlertSeverity = 'CRITICAL' | 'WARNING' | 'INFO';
export type AlertStatus = 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';
export type AlertType =
  | 'LOW_SOIL_MOISTURE'
  | 'HIGH_TEMPERATURE'
  | 'HIGH_HUMIDITY'
  | 'LOW_WATER_RESERVE'
  | 'EXCESSIVE_WATER_USE'
  | 'CROP_STRESS'
  | 'ABNORMAL_SENSOR_READING';
export type SensorKind =
  | 'SOIL_MOISTURE'
  | 'SOIL_TEMPERATURE'
  | 'AIR_TEMPERATURE'
  | 'HUMIDITY'
  | 'RAINFALL'
  | 'SOIL_PH'
  | 'LIGHT_INTENSITY'
  | 'WATER_LEVEL'
  | 'ENERGY_CONSUMPTION';
export type ReadingStatus = 'NORMAL' | 'WARNING' | 'CRITICAL';
export type CropKind = 'RICE' | 'WHEAT' | 'TOMATO' | 'COTTON' | 'MAIZE';
export type RangeValue = '1h' | '6h' | '24h' | '7d';
export type SimulatorState = 'RUNNING' | 'PAUSED' | 'FAULT';

export interface RiskFinding {
  kind: 'WATER_STRESS' | 'HEAT_STRESS' | 'EXCESS_MOISTURE';
  level: RiskLevel;
  reasons: string[];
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
    irrigationStatus: 'OFF' | 'IRRIGATING' | 'SCHEDULED';
    cropHealth: HealthState;
    riskLevel: RiskLevel;
    updatedAt: string;
  };
  irrigation: {
    mode: IrrigationMode;
    moistureThreshold: number;
    isIrrigating: boolean;
    waterUsedTotalL: number;
    elapsedMinutes: number;
    targetMinutes: number | null;
  };
  findings: RiskFinding[];
  alertCount: number;
  topAlertSeverity: AlertSeverity | null;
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
  status: ReadingStatus;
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

export interface SimulatorStatus {
  state: SimulatorState;
  speed: number;
  simTime: string;
  tickCount: number;
  lastError: string | null;
  tickIntervalMs: number;
}

export interface TwinSnapshot {
  simTime: string;
  serverTime: string;
  farm: FarmSummary;
  plots: PlotSnapshot[];
  sensors: SensorSnapshot[];
  environment: EnvironmentSnapshot;
  simulator: SimulatorStatus;
}

export interface AlertSummary {
  id: string;
  severity: AlertSeverity;
  type: AlertType;
  message: string;
  status: AlertStatus;
  createdAt: string;
  value?: number | null;
  resolvedAt?: string | null;
  acknowledgedAt?: string | null;
}

export interface PlotDetail {
  plot: PlotSnapshot;
  sensors: SensorSnapshot[];
  alerts: AlertSummary[];
  irrigationEvents: Array<{
    id: string;
    triggeredBy: string;
    startedAt: string;
    endedAt: string | null;
    durationMinutes: number | null;
    waterUsedL: number;
  }>;
  recommendations: Array<{ id: string; title: string; description: string; action: string }>;
}

export interface AlertListItem extends AlertSummary {
  plot: { id: string; code: string; name: string };
}

export interface AlertListResult {
  items: AlertListItem[];
  total: number;
  page: number;
  pageSize: number;
  counts: { critical: number; warning: number; info: number; open: number };
}

export interface AlertDetail extends AlertListItem {
  cause: string | null;
  trigger: string | null;
  recommendations: Array<{ id: string; title: string; description: string; action: string }>;
  currentReadings: PlotSnapshot['state'] | null;
  history: Array<{
    id: string;
    severity: AlertSeverity;
    status: AlertStatus;
    value: number | null;
    createdAt: string;
    resolvedAt: string | null;
  }>;
}

export interface CropRow {
  cropId: string;
  plotId: string;
  plotCode: string;
  plotName: string;
  areaHa: number;
  cropType: CropKind;
  growthStage: string;
  plantingDate: string;
  expectedHarvestDate: string;
  daysToHarvest: number;
  waterRequirementMm: number;
  tempMin: number;
  tempMax: number;
  moistureMin: number;
  moistureMax: number;
  healthStatus: HealthState;
  riskLevel: RiskLevel;
  stressIndex: number;
  estimatedYieldKg: number;
  soilMoisture: number;
  airTemperature: number;
  findings: RiskFinding[];
}

export interface CropsResult {
  crops: CropRow[];
  disclaimer: string;
}

export interface IrrigationZoneRow {
  plotId: string;
  plotCode: string;
  plotName: string;
  cropType: CropKind | null;
  mode: IrrigationMode;
  moistureThreshold: number;
  currentMoisture: number;
  status: 'IRRIGATING' | 'IDLE' | 'OFF';
  isIrrigating: boolean;
  elapsedMinutes: number;
  targetMinutes: number | null;
  waterUsedTotalL: number;
}

export interface IrrigationEventRow {
  id: string;
  plotId: string;
  plotCode: string;
  plotName: string;
  triggeredBy: string;
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number | null;
  waterUsedL: number;
}

export interface IrrigationOverview {
  summary: {
    waterUsedTodayL: number;
    reservoirPercent: number;
    reservoirCapacityL: number;
    irrigatingNow: number;
  };
  zones: IrrigationZoneRow[];
  events: IrrigationEventRow[];
}

export interface WeatherResult {
  current: EnvironmentSnapshot;
  impact: string[];
  simTime: string;
  range: RangeValue;
  history: Array<{
    timestamp: string;
    temperature: number;
    humidity: number;
    rainfall: number;
    windSpeedKmh: number;
    lightIntensity: number;
  }>;
}

export type SeriesRow = { timestamp: string } & Record<string, number | string>;

export interface AnalyticsResult {
  meta: {
    range: RangeValue;
    start: string;
    end: string;
    bucketMinutes: number;
    plots: Array<{ id: string; code: string; name: string; cropType: CropKind | null }>;
    disclaimer: string;
  };
  soilMoistureTrend: SeriesRow[];
  temperatureTrend: SeriesRow[];
  cropHealthTrend: SeriesRow[];
  rainfall: Array<{ timestamp: string; rainfallMm: number }>;
  waterConsumption: SeriesRow[];
  irrigationHistory: Array<{
    id: string;
    plotCode: string;
    triggeredBy: string;
    startedAt: string;
    endedAt: string | null;
    durationMinutes: number | null;
    waterUsedL: number;
  }>;
  plotComparison: Array<{
    plotCode: string;
    plotName: string;
    cropType: CropKind | null;
    avgSoilMoisture: number | null;
    avgAirTemperature: number | null;
    avgHealthScore: number | null;
    waterUsedL: number;
    currentStress: number | null;
  }>;
  resourceEfficiency: Array<{
    plotCode: string;
    waterUsedL: number;
    litersPerHa: number;
    avgHealthScore: number | null;
    healthPerKiloLiter: number | null;
  }>;
}

export interface SensorReadingsResult {
  sensor: {
    id: string;
    type: SensorKind;
    unit: string;
    normalMin: number;
    normalMax: number;
    plotCode: string;
    plotName: string;
  };
  range: RangeValue;
  totalPoints: number;
  points: Array<{ timestamp: string; value: number; status: ReadingStatus }>;
}

export interface SimulationContext {
  plot: { id: string; code: string; name: string; areaHa: number; cropType: CropKind };
  current: {
    soilMoisture: number;
    soilTemperature: number;
    airTemperature: number;
    humidity: number;
    recentRainfallMm: number;
  };
  preferred: { moistureMin: number; moistureMax: number; tempMin: number; tempMax: number };
  irrigationMode: IrrigationMode;
  defaultIrrigationLevel: number;
  expectedRainfallMm: number;
}

export interface SimulationMetric {
  metric: string;
  unit: string | null;
  current: number;
  baseline: number;
  simulated: number;
  changePercent: number;
  currentLabel: string | null;
  simulatedLabel: string | null;
}

export interface SimulationRecord {
  id: string;
  plotId: string;
  plotCode: string | null;
  plotName: string | null;
  name: string;
  status: 'DRAFT' | 'RUN' | 'APPLIED';
  parameters: {
    temperatureChange: number;
    rainfallChange: number;
    irrigationLevel: number;
    soilMoistureOverride: number | null;
    humidityChange: number;
  };
  horizonHours: number;
  impactReasons: string[];
  recommendedAction: string | null;
  createdAt: string;
  ranAt: string | null;
  appliedAt: string | null;
  metrics: SimulationMetric[];
  disclaimer: string;
}

export interface SimulationInput {
  plotId: string;
  name?: string;
  temperatureChange: number;
  rainfallChange: number;
  irrigationLevel: number;
  soilMoistureOverride: number | null;
  humidityChange: number;
  horizonHours: number;
}

export interface Toast {
  id: number;
  level: 'info' | 'success' | 'warning' | 'error';
  message: string;
}
