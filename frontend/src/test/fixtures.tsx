import { MemoryRouter } from 'react-router-dom';
import type { ReactElement, ReactNode } from 'react';
import { render } from '@testing-library/react';
import { SettingsProvider } from '@/context/SettingsContext';
import { TwinContext } from '@/context/TwinContext';
import type { TwinContextValue } from '@/context/TwinContext';
import type { EnvironmentSnapshot, PlotSnapshot, TwinSnapshot } from '@/types/api';

export function makePlot(overrides: Partial<PlotSnapshot> & { code?: string } = {}): PlotSnapshot {
  const code = overrides.code ?? 'A';
  const base: PlotSnapshot = {
    id: `plot-${code}`,
    code,
    name: `Plot ${code}`,
    areaHa: 6,
    soilType: 'Loam',
    rowIndex: 0,
    colIndex: 0,
    crop: {
      id: `crop-${code}`,
      cropType: 'TOMATO',
      growthStage: 'FLOWERING',
      plantingDate: '2026-04-20T00:00:00.000Z',
      expectedHarvestDate: '2026-08-20T00:00:00.000Z',
      waterRequirementMm: 600,
      tempMin: 18,
      tempMax: 29,
      moistureMin: 45,
      moistureMax: 65,
      healthStatus: 'HEALTHY',
      estimatedYieldKg: 120000
    },
    state: {
      soilMoisture: 55,
      soilTemperature: 24,
      soilPh: 6.5,
      airTemperature: 26,
      humidity: 60,
      rainfall: 0,
      recentRainfallMm: 4,
      lightIntensity: 55,
      stressIndex: 0,
      irrigationStatus: 'OFF',
      cropHealth: 'HEALTHY',
      riskLevel: 'LOW',
      updatedAt: '2026-06-10T04:00:00.000Z'
    },
    irrigation: {
      mode: 'AUTO',
      moistureThreshold: 45,
      isIrrigating: false,
      waterUsedTotalL: 1200,
      elapsedMinutes: 0,
      targetMinutes: null
    },
    findings: [],
    alertCount: 0,
    topAlertSeverity: null,
    microclimateOffsetActive: false
  };
  return {
    ...base,
    ...overrides,
    state: { ...base.state, ...(overrides.state ?? {}) },
    irrigation: { ...base.irrigation, ...(overrides.irrigation ?? {}) }
  };
}

export const ENV: EnvironmentSnapshot = {
  temperature: 27,
  humidity: 62,
  rainRateMmPerHour: 0,
  windSpeedKmh: 8,
  lightIntensity: 60,
  rainRemainingMin: 0,
  heatwaveRemainingMin: 0
};

export function makeSnapshot(plots: PlotSnapshot[] = [makePlot()], overrides: Partial<TwinSnapshot> = {}): TwinSnapshot {
  return {
    simTime: '2026-06-10T04:00:00.000Z',
    serverTime: '2026-06-10T04:00:00.000Z',
    farm: {
      id: 'farm-1',
      name: 'Test Farm',
      location: 'Nashik',
      totalAreaHa: 42.5,
      plotCount: plots.length,
      healthyCrops: plots.filter((p) => p.state.cropHealth === 'HEALTHY').length,
      activeAlerts: 2,
      waterUsedTodayL: 1350,
      reservoirPercent: 74,
      reservoirCapacityL: 60000,
      sensorConnectivityPercent: 98,
      overallCondition: 'HEALTHY',
      soilCondition: 'GOOD',
      cropStress: 'LOW',
      irrigationMode: 'AUTO'
    },
    plots,
    sensors: [],
    environment: ENV,
    simulator: { state: 'RUNNING', speed: 1, simTime: '2026-06-10T04:00:00.000Z', tickCount: 3, lastError: null, tickIntervalMs: 3000 },
    ...overrides
  };
}

export function twinValue(snapshot: TwinSnapshot | null, overrides: Partial<TwinContextValue> = {}): TwinContextValue {
  return {
    snapshot,
    connection: 'live',
    loadError: null,
    loading: false,
    lastSyncAt: Date.now() - 4000,
    alertsVersion: 0,
    toasts: [],
    pushToast: () => {},
    dismissToast: () => {},
    reload: () => {},
    initializeTwin: async () => {},
    setSimulatorStatus: () => {},
    ...overrides
  };
}

export function renderWithProviders(ui: ReactElement, value: TwinContextValue, route = '/'): ReturnType<typeof render> {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <MemoryRouter initialEntries={[route]}>
        <SettingsProvider>
          <TwinContext.Provider value={value}>{children}</TwinContext.Provider>
        </SettingsProvider>
      </MemoryRouter>
    );
  }
  return render(ui, { wrapper: Wrapper });
}
