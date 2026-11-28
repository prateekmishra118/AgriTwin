import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ENV, makePlot } from '@/test/fixtures';
import { FarmGrid2D } from './FarmGrid2D';

const plots = [
  makePlot({ code: 'A', rowIndex: 0, colIndex: 0 }),
  makePlot({ code: 'B', rowIndex: 0, colIndex: 1, state: { soilMoisture: 38, riskLevel: 'MEDIUM', cropHealth: 'WATER_STRESS' } as never, alertCount: 1, topAlertSeverity: 'WARNING' }),
  makePlot({ code: 'F', rowIndex: 1, colIndex: 2, state: { airTemperature: 35, riskLevel: 'HIGH', cropHealth: 'HEAT_STRESS' } as never, alertCount: 2, topAlertSeverity: 'CRITICAL' })
];

describe('FarmGrid2D', () => {
  it('reflects each plot condition: healthy, warning and alert', () => {
    render(<FarmGrid2D plots={plots} environment={ENV} selectedId={null} onSelect={() => {}} />);
    expect(screen.getByTestId('plot-cell-A')).toHaveAttribute('data-state', 'healthy');
    expect(screen.getByTestId('plot-cell-B')).toHaveAttribute('data-state', 'warning');
    expect(screen.getByTestId('plot-cell-F')).toHaveAttribute('data-state', 'critical');
    expect(screen.getByTestId('plot-cell-F')).toHaveTextContent('ALERT');
    expect(screen.getByTestId('plot-cell-F')).toHaveTextContent('HEAT');
  });

  it('updates the visual state when the digital twin state changes', () => {
    const { rerender } = render(<FarmGrid2D plots={[plots[0]]} environment={ENV} selectedId={null} onSelect={() => {}} />);
    expect(screen.getByTestId('plot-cell-A')).toHaveAttribute('data-state', 'healthy');

    const degraded = makePlot({ code: 'A', state: { soilMoisture: 20, riskLevel: 'HIGH', cropHealth: 'CRITICAL' } as never });
    rerender(<FarmGrid2D plots={[degraded]} environment={ENV} selectedId={null} onSelect={() => {}} />);
    expect(screen.getByTestId('plot-cell-A')).toHaveAttribute('data-state', 'critical');
    expect(screen.getByTestId('plot-cell-A')).toHaveTextContent('20.0%');
  });

  it('shows an irrigation indicator only while a plot is being irrigated', () => {
    const idle = makePlot({ code: 'A' });
    const active = makePlot({ code: 'B', irrigation: { isIrrigating: true, targetMinutes: 12, elapsedMinutes: 5 } as never });
    render(<FarmGrid2D plots={[idle, active]} environment={ENV} selectedId={null} onSelect={() => {}} />);
    expect(screen.getByTestId('plot-cell-A')).toHaveAttribute('data-irrigating', 'false');
    expect(screen.getByTestId('plot-cell-A')).not.toHaveTextContent('IRRIGATING');
    expect(screen.getByTestId('plot-cell-B')).toHaveAttribute('data-irrigating', 'true');
    expect(screen.getByTestId('plot-cell-B')).toHaveTextContent('IRRIGATING');
    expect(screen.getByTestId('plot-cell-B')).toHaveTextContent('5/12 min');
  });

  it('draws a rain overlay only while it is raining', () => {
    const { container, rerender } = render(<FarmGrid2D plots={plots} environment={ENV} selectedId={null} onSelect={() => {}} />);
    expect(container.querySelectorAll('.anim-rain')).toHaveLength(0);
    rerender(<FarmGrid2D plots={plots} environment={{ ...ENV, rainRateMmPerHour: 6 }} selectedId={null} onSelect={() => {}} />);
    expect(container.querySelectorAll('.anim-rain')).toHaveLength(plots.length);
  });

  it('selects a plot on click and marks the selected plot', () => {
    const onSelect = vi.fn();
    render(<FarmGrid2D plots={plots} environment={ENV} selectedId="plot-B" onSelect={onSelect} />);
    fireEvent.click(screen.getByTestId('plot-cell-F'));
    expect(onSelect).toHaveBeenCalledWith(plots[2]);
    expect(screen.getByTestId('plot-cell-B')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('plot-cell-A')).toHaveAttribute('aria-pressed', 'false');
  });
});
