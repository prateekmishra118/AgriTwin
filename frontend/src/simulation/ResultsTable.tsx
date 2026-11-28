import type { SimulationMetric } from '@/types/api';
import { fmt, fmtInt, fmtLiters, signed } from '@/utils/format';

type Direction = 'up-good' | 'down-good' | 'neutral';

const DIRECTION: Record<string, Direction> = {
  'Soil Moisture': 'neutral',
  'Water Usage': 'neutral',
  'Crop Stress': 'down-good',
  'Crop Health': 'up-good',
  Risk: 'down-good',
  'Estimated Yield': 'up-good'
};

const RISK_LABELS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export function formatMetricValue(metric: string, value: number, label: string | null, unit: string | null): string {
  if (metric === 'Risk') return label ?? RISK_LABELS[Math.max(0, Math.min(3, Math.round(value)))];
  if (metric === 'Estimated Yield') return `${fmtInt(value)} kg`;
  if (metric === 'Water Usage') return fmtLiters(value);
  if (metric === 'Soil Moisture') return `${fmt(value)} %`;
  return `${fmt(value)}${unit && unit !== 'index' && unit !== 'score' ? ` ${unit}` : ''}`;
}

export function changeTone(metric: string, changePercent: number): 'good' | 'bad' | 'neutral' {
  if (Math.abs(changePercent) < 0.05) return 'neutral';
  const direction = DIRECTION[metric] ?? 'neutral';
  if (direction === 'neutral') return 'neutral';
  const up = changePercent > 0;
  if (direction === 'up-good') return up ? 'good' : 'bad';
  return up ? 'bad' : 'good';
}

const TONE_COLOR = { good: 'var(--color-green-deep)', bad: 'var(--color-red)', neutral: 'var(--color-ink-2)' };

export function ResultsTable({ metrics, horizonHours }: { metrics: SimulationMetric[]; horizonHours: number }) {
  return (
    <table className="tbl" aria-label="Simulation results">
      <thead>
        <tr>
          <th>Metric</th>
          <th style={{ textAlign: 'right' }}>Current</th>
          <th style={{ textAlign: 'right' }}>Baseline ({horizonHours} h)</th>
          <th style={{ textAlign: 'right' }}>Simulated ({horizonHours} h)</th>
          <th style={{ textAlign: 'right' }}>Change</th>
        </tr>
      </thead>
      <tbody>
        {metrics.map((m) => {
          const tone = changeTone(m.metric, m.changePercent);
          const arrow = Math.abs(m.changePercent) < 0.05 ? '' : m.changePercent > 0 ? '▲ ' : '▼ ';
          return (
            <tr key={m.metric}>
              <td>
                <strong>{m.metric}</strong>
              </td>
              <td className="mono" style={{ textAlign: 'right' }}>
                {formatMetricValue(m.metric, m.current, m.currentLabel, m.unit)}
              </td>
              <td className="mono text-gray" style={{ textAlign: 'right' }}>
                {formatMetricValue(m.metric, m.baseline, m.metric === 'Risk' ? RISK_LABELS[Math.round(m.baseline)] : null, m.unit)}
              </td>
              <td className="mono font-semibold" style={{ textAlign: 'right' }}>
                {formatMetricValue(m.metric, m.simulated, m.simulatedLabel, m.unit)}
              </td>
              <td className="mono font-semibold" style={{ textAlign: 'right', color: TONE_COLOR[tone] }}>
                {arrow}
                {signed(m.changePercent)}%
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
