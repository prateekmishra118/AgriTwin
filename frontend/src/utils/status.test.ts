import { describe, it, expect } from 'vitest';
import { makePlot } from '@/test/fixtures';
import { alertStatusBadge, healthBadge, plotVisualState, readingBadge, riskBadge, severityBadge } from './status';

describe('plotVisualState', () => {
  it('is healthy for low risk with no alerts', () => {
    expect(plotVisualState(makePlot())).toBe('healthy');
  });

  it('is warning for medium risk or a warning alert', () => {
    expect(plotVisualState(makePlot({ state: { riskLevel: 'MEDIUM' } as never }))).toBe('warning');
    expect(plotVisualState(makePlot({ topAlertSeverity: 'WARNING' }))).toBe('warning');
  });

  it('is critical for high risk or a critical alert', () => {
    expect(plotVisualState(makePlot({ state: { riskLevel: 'HIGH' } as never }))).toBe('critical');
    expect(plotVisualState(makePlot({ topAlertSeverity: 'CRITICAL' }))).toBe('critical');
  });
});

describe('semantic badges', () => {
  it('uses green for healthy, amber for warnings and red for critical conditions', () => {
    expect(riskBadge('LOW').className).toBe('badge-green');
    expect(riskBadge('MEDIUM').className).toBe('badge-amber');
    expect(riskBadge('CRITICAL').className).toBe('badge-red');
    expect(healthBadge('WATER_STRESS').className).toBe('badge-amber');
    expect(severityBadge('INFO').className).toBe('badge-blue');
    expect(alertStatusBadge('RESOLVED').className).toBe('badge-gray');
  });

  it('shows a fault badge for faulty sensors regardless of the reading status', () => {
    expect(readingBadge('NORMAL', true).label).toBe('FAULT');
    expect(readingBadge('WARNING').className).toBe('badge-amber');
  });
});
