import { api } from './api';
import type {
  AlertDetail,
  AlertListResult,
  AnalyticsResult,
  CropsResult,
  IrrigationMode,
  IrrigationOverview,
  PlotDetail,
  RangeValue,
  SensorReadingsResult,
  SensorSnapshot,
  SimulationContext,
  SimulationInput,
  SimulationRecord,
  SimulatorStatus,
  TwinSnapshot,
  WeatherResult,
  EnvironmentSnapshot,
  PlotSnapshot
} from '@/types/api';

function qs(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const getTwinState = (signal?: AbortSignal) => api.get<TwinSnapshot>('/digital-twin/state', signal);
export const getPlotDetail = (id: string, signal?: AbortSignal) => api.get<PlotDetail>(`/plots/${id}`, signal);

export const getSensors = (params: { plotId?: string; type?: string; status?: string; search?: string }, signal?: AbortSignal) =>
  api.get<SensorSnapshot[]>(`/sensors${qs(params)}`, signal);

export const getSensorReadings = (
  params: { sensorId: string; range: RangeValue; limit?: number },
  signal?: AbortSignal
) => api.get<SensorReadingsResult>(`/sensors/readings${qs(params)}`, signal);

export const getCrops = (signal?: AbortSignal) => api.get<CropsResult>('/crops', signal);

export const getIrrigation = (signal?: AbortSignal) => api.get<IrrigationOverview>('/irrigation', signal);
export const getIrrigationEstimate = (minutes: number, signal?: AbortSignal) =>
  api.get<{ durationMinutes: number; waterUsedL: number }>(`/irrigation/estimate${qs({ minutes })}`, signal);
export const startIrrigation = (plotId: string, durationMinutes: number) =>
  api.post<{ plot: PlotSnapshot; estimate: { durationMinutes: number; waterUsedL: number } }>('/irrigation', {
    action: 'START',
    plotId,
    durationMinutes
  });
export const stopIrrigation = (plotId: string) => api.post<{ plot: PlotSnapshot }>('/irrigation', { action: 'STOP', plotId });
export const setIrrigationMode = (plotId: string, mode: IrrigationMode, moistureThreshold?: number) =>
  api.post<{ plot: PlotSnapshot }>('/irrigation', { action: 'SET_MODE', plotId, mode, moistureThreshold });

export const getWeather = (range: RangeValue, signal?: AbortSignal) => api.get<WeatherResult>(`/weather${qs({ range })}`, signal);
export const triggerWeatherEvent = (event: { type: 'RAIN' | 'HEATWAVE' | 'CLEAR'; durationMinutes?: number }) =>
  api.post<EnvironmentSnapshot>('/weather/events', event);

export interface AlertQuery {
  status?: string;
  severity?: string;
  plotId?: string;
  type?: string;
  search?: string;
  sortBy?: string;
  sortDir?: string;
  page?: number;
  pageSize?: number;
}
export const getAlerts = (query: AlertQuery, signal?: AbortSignal) => api.get<AlertListResult>(`/alerts${qs({ ...query })}`, signal);
export const getAlert = (id: string, signal?: AbortSignal) => api.get<AlertDetail>(`/alerts/${id}`, signal);
export const acknowledgeAlert = (id: string) => api.post<AlertDetail>(`/alerts/${id}/acknowledge`);
export const resolveAlert = (id: string) => api.post<AlertDetail>(`/alerts/${id}/resolve`);

export const getAnalytics = (params: { range: RangeValue; plotId?: string; crop?: string }, signal?: AbortSignal) =>
  api.get<AnalyticsResult>(`/analytics${qs(params)}`, signal);

export const getSimulationContext = (plotId: string, signal?: AbortSignal) =>
  api.get<SimulationContext>(`/simulations/context${qs({ plotId })}`, signal);
export const getSimulations = (plotId?: string, signal?: AbortSignal) =>
  api.get<SimulationRecord[]>(`/simulations${qs({ plotId })}`, signal);
export const createSimulation = (input: SimulationInput) => api.post<SimulationRecord>('/simulations', input);
export const runSimulation = (id: string) => api.post<SimulationRecord>(`/simulations/${id}/run`);
export const applySimulation = (id: string) => api.post<SimulationRecord>(`/simulations/${id}/apply`, { confirm: true });

export const getSimulatorStatus = (signal?: AbortSignal) => api.get<SimulatorStatus>('/simulator/status', signal);
export const startSimulator = () => api.post<SimulatorStatus>('/simulator/start');
export const pauseSimulator = () => api.post<SimulatorStatus>('/simulator/pause');
export const resetSimulator = () => api.post<SimulatorStatus>('/simulator/reset');
export const setSimulatorSpeed = (speed: number) => api.post<SimulatorStatus>('/simulator/speed', { speed });
export const injectSensorFault = (sensorId: string, ticks = 4) => api.post<{ sensorId: string; ticks: number }>('/simulator/fault', { sensorId, ticks });
export const initializeTwin = () => api.post<{ ready: boolean }>('/simulator/initialize');
