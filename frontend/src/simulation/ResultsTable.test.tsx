import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ResultsTable, changeTone, formatMetricValue } from './ResultsTable';
import type { SimulationMetric } from '@/types/api';

const metrics: SimulationMetric[] = [
  { metric: 'Soil Moisture', unit: '%', current: 55, baseline: 40, simulated: 30, changePercent: -45.5, currentLabel: null, simulatedLabel: null },
  { metric: 'Water Usage', unit: 'L', current: 675, baseline: 675, simulated: 0, changePercent: -100, currentLabel: null, simulatedLabel: null },
  { metric: 'Crop Stress', unit: 'index', current: 5, baseline: 20, simulated: 64, changePercent: 1180, currentLabel: null, simulatedLabel: null },
  { metric: 'Risk', unit: 'level', current: 0, baseline: 1, simulated: 2, changePercent: 100, currentLabel: 'LOW', simulatedLabel: 'HIGH' },
  { metric: 'Estimated Yield', unit: 'kg', current: 120000, baseline: 110000, simulated: 90000, changePercent: -25, currentLabel: null, simulatedLabel: null }
];

describe('ResultsTable', () => {
  it('shows current, baseline, simulated and change for every metric', () => {
    render(<ResultsTable metrics={metrics} horizonHours={24} />);
    expect(screen.getByText('Soil Moisture')).toBeInTheDocument();
    expect(screen.getByText('Baseline (24 h)')).toBeInTheDocument();
    expect(screen.getByText('Simulated (24 h)')).toBeInTheDocument();
    expect(screen.getByText('-45.5%', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('HIGH')).toBeInTheDocument();
    expect(screen.getByText('LOW')).toBeInTheDocument();
  });

  it('formats metric values with their units', () => {
    expect(formatMetricValue('Estimated Yield', 90000, null, 'kg')).toContain('kg');
    expect(formatMetricValue('Water Usage', 675, null, 'L')).toBe('675 L');
    expect(formatMetricValue('Risk', 2, null, 'level')).toBe('HIGH');
  });

  it('colours changes by whether the direction is good or bad for the farm', () => {
    expect(changeTone('Crop Stress', 50)).toBe('bad');
    expect(changeTone('Crop Stress', -20)).toBe('good');
    expect(changeTone('Estimated Yield', -10)).toBe('bad');
    expect(changeTone('Crop Health', 10)).toBe('good');
    expect(changeTone('Water Usage', 40)).toBe('neutral');
    expect(changeTone('Crop Stress', 0)).toBe('neutral');
  });
});
