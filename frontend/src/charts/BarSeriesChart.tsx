import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EmptyState } from '@/components/Feedback';
import type { RangeValue } from '@/types/api';
import { fmtAxisTime, fmtDateTime } from '@/utils/format';
import type { ChartSeries } from './TrendChart';

interface BarSeriesChartProps {
  data: Array<Record<string, number | string>>;
  series: ChartSeries[];
  unit: string;
  xKey?: string;
  range?: RangeValue;
  stacked?: boolean;
  height?: number;
  emptyHint?: string;
}

export function BarSeriesChart({ data, series, unit, xKey = 'timestamp', range, stacked = false, height = 240, emptyHint }: BarSeriesChartProps) {
  if (data.length === 0) {
    return <EmptyState title="No data for this range" hint={emptyHint ?? 'Nothing recorded in the selected period.'} />;
  }
  const timeAxis = xKey === 'timestamp' && range !== undefined;
  return (
    <div style={{ width: '100%', height }} role="img" aria-label={`Bar chart in ${unit}`}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 6, right: 12, bottom: 0, left: -8 }}>
          <CartesianGrid stroke="#e0e5e1" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey={xKey} tickFormatter={timeAxis ? (v: string) => fmtAxisTime(v, range as RangeValue) : undefined} tick={{ fontSize: 11 }} minTickGap={24} />
          <YAxis tick={{ fontSize: 11 }} width={52} />
          <Tooltip
            labelFormatter={timeAxis ? (label) => fmtDateTime(String(label)) : undefined}
            formatter={(value) => `${typeof value === 'number' ? value.toFixed(1) : String(value)} ${unit}`}
            contentStyle={{ fontSize: 12, borderRadius: 2 }}
          />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 11 }} />}
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.name ?? s.key} fill={s.color} stackId={stacked ? 'stack' : undefined} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
