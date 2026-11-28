import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { makePlot, makeSnapshot, renderWithProviders, twinValue } from '@/test/fixtures';
import { DashboardPage } from './DashboardPage';

vi.mock('@/services/endpoints', () => ({
  getAlerts: vi.fn().mockResolvedValue({
    items: [
      {
        id: 'a1',
        severity: 'CRITICAL',
        type: 'HIGH_TEMPERATURE',
        message: 'Air temperature in Plot F is 35°C.',
        status: 'ACTIVE',
        createdAt: '2026-06-10T04:00:00.000Z',
        value: 35,
        plot: { id: 'plot-F', code: 'F', name: 'Plot F' }
      }
    ],
    total: 1,
    page: 1,
    pageSize: 5,
    counts: { critical: 1, warning: 0, info: 0, open: 1 }
  }),
  startSimulator: vi.fn(),
  pauseSimulator: vi.fn(),
  resetSimulator: vi.fn(),
  setSimulatorSpeed: vi.fn()
}));

describe('DashboardPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('presents the operational summary from the live twin state', async () => {
    const plots = [makePlot({ code: 'A' }), makePlot({ code: 'B', state: { soilMoisture: 38, cropHealth: 'WATER_STRESS', riskLevel: 'MEDIUM' } as never })];
    renderWithProviders(<DashboardPage />, twinValue(makeSnapshot(plots)));

    expect(screen.getByText('AGRI TWIN')).toBeInTheDocument();
    expect(screen.getByText(/DIGITAL TWIN ONLINE/)).toBeInTheDocument();
    expect(screen.getByText(/Last synchronized: 4 seconds ago/)).toBeInTheDocument();
    expect(screen.getByText('42.5')).toBeInTheDocument();
    expect(screen.getByText('1 / 2')).toBeInTheDocument();
    expect(screen.getByText('74%')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Active Alerts/ })).toHaveAttribute('href', '/alerts');
    expect(screen.getByRole('link', { name: /Healthy Crops/ })).toHaveAttribute('href', '/crops');
    expect(await screen.findByText('High temperature')).toBeInTheDocument();
  });

  it('shows the twin as offline when the live connection is lost', () => {
    renderWithProviders(<DashboardPage />, twinValue(makeSnapshot(), { connection: 'offline' }));
    expect(screen.getByText(/DIGITAL TWIN OFFLINE/)).toBeInTheDocument();
  });

  it('shows the simulator state', () => {
    const snapshot = makeSnapshot();
    snapshot.simulator.state = 'PAUSED';
    renderWithProviders(<DashboardPage />, twinValue(snapshot));
    expect(screen.getAllByText('PAUSED').length).toBeGreaterThan(0);
  });
});
