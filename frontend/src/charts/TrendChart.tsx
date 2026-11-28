import { CartesianGrid, Legend, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EmptyState } from '@/components/Feedback';
import type { RangeValue } from '@/types/api';
import { fmtAxisTime, fmtDateTime } from '@/utils/format';

export interface ChartSeries {
  key: string;
  name?: string;
  color: string;
}

interface TrendChartProps {
  data: Array<Record<string, number | string>>;
  series: ChartSeries[];
  range: RangeValue;
  unit: string;
  height?: number;
  band?: { min: number; max: number };
  yDomain?: [number | 'auto', number | 'auto'];
}

export function TrendChart({ data, series, range, unit, height = 240, band, yDomain }: TrendChartProps) {
  if (data.length === 0) {
    return <EmptyState title="No data for this range" hint="Let the simulator run for a while, or choose a longer range." />;
  }
  return (
    <div style={{ width: '100%', height }} role="img" aria-label={`Trend chart in ${unit}`}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 6, right: 12, bottom: 0, left: -8 }}>
          <CartesianGrid stroke="#e0e5e1" strokeDasharray="3 3" />
          {band && <ReferenceArea y1={band.min} y2={band.max} fill="#2e7d4a" fillOpacity={0.08} stroke="#5c8f6b" strokeOpacity={0.4} />}
          <XAxis dataKey="timestamp" tickFormatter={(v: string) => fmtAxisTime(v, range)} tick={{ fontSize: 11 }} minTickGap={28} />
          <YAxis tick={{ fontSize: 11 }} domain={yDomain ?? ['auto', 'auto']} unit={unit === '%' || unit === '°C' ? unit : undefined} width={48} />
          <Tooltip
            labelFormatter={(label) => fmtDateTime(String(label))}
            formatter={(value) => `${typeof value === 'number' ? value.toFixed(1) : String(value)} ${unit}`}
            contentStyle={{ fontSize: 12, borderRadius: 2 }}
          />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 11 }} />}
          {series.map((s) => (
            <Line key={s.key} type="monotone" dataKey={s.key} name={s.name ?? s.key} stroke={s.color} strokeWidth={1.8} dot={false} connectNulls isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
