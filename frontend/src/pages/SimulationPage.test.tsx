import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { makePlot, makeSnapshot, renderWithProviders, twinValue } from '@/test/fixtures';
import type { SimulationRecord } from '@/types/api';
import { SimulationPage } from './SimulationPage';

const record = (status: SimulationRecord['status']): SimulationRecord => ({
  id: 'sim-1',
  plotId: 'plot-B',
  plotCode: 'B',
  plotName: 'Plot B',
  name: 'Plot B scenario',
  status,
  parameters: { temperatureChange: 4, rainfallChange: 0, irrigationLevel: 50, soilMoistureOverride: null, humidityChange: 0 },
  horizonHours: 24,
  impactReasons: ['A temperature change of +4°C increases evapotranspiration and water demand.'],
  recommendedAction: 'Increase irrigation to 65% to keep soil moisture within the preferred range.',
  createdAt: '2026-06-10T04:00:00.000Z',
  ranAt: '2026-06-10T04:00:01.000Z',
  appliedAt: status === 'APPLIED' ? '2026-06-10T04:00:05.000Z' : null,
  metrics: [
    { metric: 'Soil Moisture', unit: '%', current: 55, baseline: 40, simulated: 31, changePercent: -43.6, currentLabel: null, simulatedLabel: null },
    { metric: 'Risk', unit: 'level', current: 0, baseline: 1, simulated: 2, changePercent: 100, currentLabel: 'LOW', simulatedLabel: 'HIGH' }
  ],
  disclaimer: 'model-based'
});

const mocks = vi.hoisted(() => ({
  getSimulationContext: vi.fn(),
  getSimulations: vi.fn(),
  createSimulation: vi.fn(),
  runSimulation: vi.fn(),
  applySimulation: vi.fn()
}));

vi.mock('@/services/endpoints', () => mocks);

describe('SimulationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSimulationContext.mockResolvedValue({
      plot: { id: 'plot-B', code: 'B', name: 'Plot B', areaHa: 6, cropType: 'TOMATO' },
      current: { soilMoisture: 55, soilTemperature: 24, airTemperature: 27, humidity: 60, recentRainfallMm: 4 },
      preferred: { moistureMin: 45, moistureMax: 65, tempMin: 18, tempMax: 29 },
      irrigationMode: 'AUTO',
      defaultIrrigationLevel: 50,
      expectedRainfallMm: 4.8
    });
    mocks.getSimulations.mockResolvedValue([]);
    mocks.createSimulation.mockResolvedValue(record('DRAFT'));
    mocks.runSimulation.mockResolvedValue(record('RUN'));
    mocks.applySimulation.mockResolvedValue(record('APPLIED'));
  });

  const render = () => renderWithProviders(<SimulationPage />, twinValue(makeSnapshot([makePlot({ code: 'B' })])), '/simulation?plot=plot-B');

  it('keeps APPLY disabled until a simulation has been run, and never calls apply from a run', async () => {
    render();
    await screen.findByText(/Current plan: 50%/);
    expect(screen.queryByText('APPLY SCENARIO')).toBeNull();

    fireEvent.change(screen.getByLabelText('Temperature change', { selector: 'input[type="range"]' }), { target: { value: '4' } });
    fireEvent.click(screen.getByText('RUN SIMULATION'));

    expect(await screen.findByText('Impact analysis')).toBeInTheDocument();
    expect(mocks.createSimulation).toHaveBeenCalledWith(expect.objectContaining({ plotId: 'plot-B', temperatureChange: 4, irrigationLevel: 50, soilMoistureOverride: null }));
    expect(mocks.runSimulation).toHaveBeenCalledWith('sim-1');
    expect(mocks.applySimulation).not.toHaveBeenCalled();
    expect(screen.getByText('APPLY SCENARIO')).not.toBeDisabled();
    expect(screen.getByText(/Increase irrigation to 65%/)).toBeInTheDocument();
  });

  it('requires an explicit confirmation before applying a scenario to the real twin', async () => {
    render();
    await screen.findByText(/Current plan: 50%/);
    fireEvent.click(screen.getByText('RUN SIMULATION'));
    fireEvent.click(await screen.findByText('APPLY SCENARIO'));

    expect(screen.getByRole('dialog', { name: /Apply scenario to the live digital twin/ })).toBeInTheDocument();
    expect(mocks.applySimulation).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('CANCEL'));
    expect(mocks.applySimulation).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('APPLY SCENARIO'));
    fireEvent.click(screen.getByText('APPLY TO DIGITAL TWIN'));
    await waitFor(() => expect(mocks.applySimulation).toHaveBeenCalledWith('sim-1'));
    expect(await screen.findByText(/has been applied to the live digital twin/)).toBeInTheDocument();
  });

  it('flags results as stale and blocks apply when parameters change after a run', async () => {
    render();
    await screen.findByText(/Current plan: 50%/);
    fireEvent.click(screen.getByText('RUN SIMULATION'));
    await screen.findByText('Impact analysis');

    fireEvent.change(screen.getByLabelText('Humidity change', { selector: 'input[type="range"]' }), { target: { value: '10' } });
    expect(screen.getByText(/Parameters changed since this run/)).toBeInTheDocument();
    expect(screen.getByText('APPLY SCENARIO')).toBeDisabled();
  });

  it('shows the server error when a run fails', async () => {
    mocks.runSimulation.mockRejectedValueOnce(new Error('Simulation failed'));
    render();
    await screen.findByText(/Current plan: 50%/);
    fireEvent.click(screen.getByText('RUN SIMULATION'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Simulation failed');
  });
});
