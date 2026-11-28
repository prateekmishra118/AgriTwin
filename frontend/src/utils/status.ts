import type {
  AlertSeverity,
  AlertStatus,
  CropKind,
  HealthState,
  IrrigationMode,
  PlotSnapshot,
  ReadingStatus,
  RiskLevel,
  SensorKind,
  SimulatorState
} from '@/types/api';

export interface BadgeStyle {
  label: string;
  className: string;
}

export function riskBadge(level: RiskLevel): BadgeStyle {
  switch (level) {
    case 'LOW':
      return { label: 'LOW', className: 'badge-green' };
    case 'MEDIUM':
      return { label: 'MEDIUM', className: 'badge-amber' };
    case 'HIGH':
      return { label: 'HIGH', className: 'badge-red' };
    case 'CRITICAL':
      return { label: 'CRITICAL', className: 'badge-red' };
  }
}

export function healthBadge(health: HealthState): BadgeStyle {
  switch (health) {
    case 'HEALTHY':
      return { label: 'HEALTHY', className: 'badge-green' };
    case 'WATER_STRESS':
      return { label: 'WATER STRESS', className: 'badge-amber' };
    case 'HEAT_STRESS':
      return { label: 'HEAT STRESS', className: 'badge-amber' };
    case 'EXCESS_MOISTURE_RISK':
      return { label: 'EXCESS MOISTURE', className: 'badge-blue' };
    case 'CRITICAL':
      return { label: 'CRITICAL', className: 'badge-red' };
  }
}

export function severityBadge(severity: AlertSeverity): BadgeStyle {
  switch (severity) {
    case 'CRITICAL':
      return { label: 'CRITICAL', className: 'badge-red' };
    case 'WARNING':
      return { label: 'WARNING', className: 'badge-amber' };
    case 'INFO':
      return { label: 'INFO', className: 'badge-blue' };
  }
}

export function readingBadge(status: ReadingStatus, fault = false): BadgeStyle {
  if (fault) return { label: 'FAULT', className: 'badge-red' };
  switch (status) {
    case 'NORMAL':
      return { label: 'NORMAL', className: 'badge-green' };
    case 'WARNING':
      return { label: 'WARNING', className: 'badge-amber' };
    case 'CRITICAL':
      return { label: 'CRITICAL', className: 'badge-red' };
  }
}

export function alertStatusBadge(status: AlertStatus): BadgeStyle {
  switch (status) {
    case 'ACTIVE':
      return { label: 'ACTIVE', className: 'badge-red' };
    case 'ACKNOWLEDGED':
      return { label: 'ACKNOWLEDGED', className: 'badge-amber' };
    case 'RESOLVED':
      return { label: 'RESOLVED', className: 'badge-gray' };
  }
}

export function modeBadge(mode: IrrigationMode): BadgeStyle {
  switch (mode) {
    case 'AUTO':
      return { label: 'AUTO', className: 'badge-green' };
    case 'MANUAL':
      return { label: 'MANUAL', className: 'badge-blue' };
    case 'OFF':
      return { label: 'OFF', className: 'badge-gray' };
  }
}

export function simulatorBadge(state: SimulatorState): BadgeStyle {
  switch (state) {
    case 'RUNNING':
      return { label: 'RUNNING', className: 'badge-green' };
    case 'PAUSED':
      return { label: 'PAUSED', className: 'badge-amber' };
    case 'FAULT':
      return { label: 'FAULT', className: 'badge-red' };
  }
}

export type PlotVisualState = 'healthy' | 'warning' | 'critical';

export function plotVisualState(plot: PlotSnapshot): PlotVisualState {
  const risk = plot.state.riskLevel;
  if (risk === 'HIGH' || risk === 'CRITICAL' || plot.topAlertSeverity === 'CRITICAL') return 'critical';
  if (risk === 'MEDIUM' || plot.topAlertSeverity === 'WARNING') return 'warning';
  return 'healthy';
}

export const VISUAL_LABEL: Record<PlotVisualState, string> = {
  healthy: 'HEALTHY',
  warning: 'WARNING',
  critical: 'ALERT'
};

export const SENSOR_LABEL: Record<SensorKind, string> = {
  SOIL_MOISTURE: 'Soil Moisture',
  SOIL_TEMPERATURE: 'Soil Temperature',
  AIR_TEMPERATURE: 'Air Temperature',
  HUMIDITY: 'Humidity',
  RAINFALL: 'Rainfall',
  SOIL_PH: 'Soil pH',
  LIGHT_INTENSITY: 'Light Intensity',
  WATER_LEVEL: 'Water Level',
  ENERGY_CONSUMPTION: 'Energy Consumption'
};

export const SENSOR_ABBR: Record<SensorKind, string> = {
  SOIL_MOISTURE: 'SM',
  SOIL_TEMPERATURE: 'ST',
  AIR_TEMPERATURE: 'AT',
  HUMIDITY: 'HU',
  RAINFALL: 'RF',
  SOIL_PH: 'PH',
  LIGHT_INTENSITY: 'LI',
  WATER_LEVEL: 'WL',
  ENERGY_CONSUMPTION: 'EN'
};

export const CROP_LABEL: Record<CropKind, string> = {
  RICE: 'Rice',
  WHEAT: 'Wheat',
  TOMATO: 'Tomato',
  COTTON: 'Cotton',
  MAIZE: 'Maize'
};

export const PLOT_COLORS = ['#2e7d4a', '#1c6ba5', '#b87a07', '#8a4f9e', '#b3261e', '#3a8f8f', '#6b756e', '#7a5c2e'];

export function plotColor(index: number): string {
  return PLOT_COLORS[index % PLOT_COLORS.length];
}
