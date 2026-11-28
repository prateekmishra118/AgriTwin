import { useState } from 'react';
import { BarSeriesChart } from '@/charts/BarSeriesChart';
import { TrendChart } from '@/charts/TrendChart';
import { ErrorState } from '@/components/Feedback';
import { MetricTile } from '@/components/MetricTile';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { RangeSelect } from '@/components/RangeSelect';
import { useApi } from '@/hooks/useApi';
import { useNow } from '@/hooks/useNow';
import { useTwin } from '@/hooks/useTwin';
import { toApiError } from '@/services/api';
import { getWeather, triggerWeatherEvent } from '@/services/endpoints';
import type { RangeValue } from '@/types/api';
import { fmt } from '@/utils/format';

function impactFor(env: { rainRateMmPerHour: number; temperature: number; heatwaveRemainingMin: number; humidity: number }): string[] {
  const out: string[] = [];
  if (env.rainRateMmPerHour > 0) out.push('Rainfall is raising soil moisture, which reduces irrigation requirements and water consumption.');
  if (env.temperature > 33 || env.heatwaveRemainingMin > 0) out.push('High temperature is increasing evapotranspiration and crop water demand.');
  if (env.humidity > 85) out.push('High humidity raises fungal disease risk and lowers evaporation.');
  if (out.length === 0) out.push('Conditions are normal. No unusual environmental effect on the digital twin.');
  return out;
}

export function WeatherPage() {
  const { snapshot, pushToast } = useTwin();
  const [range, setRange] = useState<RangeValue>('24h');
  const [busy, setBusy] = useState(false);
  const now = useNow(30000);
  const history = useApi((signal) => getWeather(range, signal), [range, Math.floor(now / 30000)]);

  if (!snapshot) return null;
  const env = snapshot.environment;

  async function trigger(event: { type: 'RAIN' | 'HEATWAVE' | 'CLEAR'; durationMinutes?: number }) {
    setBusy(true);
    try {
      await triggerWeatherEvent(event);
    } catch (err) {
      pushToast('error', toApiError(err).message);
    } finally {
      setBusy(false);
    }
  }

  const rows = history.data?.history ?? [];
  const tempData = rows.map((r) => ({ timestamp: r.timestamp, temperature: r.temperature }));
  const humidityData = rows.map((r) => ({ timestamp: r.timestamp, humidity: r.humidity }));
  const rainData = rows.map((r) => ({ timestamp: r.timestamp, rainfall: r.rainfall }));

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Weather & Environment" subtitle="Simulated environment driving every plot. Environmental events change soil moisture, water demand and risk." />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile label="Temperature" value={fmt(env.temperature)} unit="°C" tone={env.temperature > 33 ? 'red' : 'green'} sub={env.heatwaveRemainingMin > 0 ? 'Heatwave active' : undefined} />
        <MetricTile label="Humidity" value={fmt(env.humidity, 0)} unit="%" tone="blue" />
        <MetricTile label="Rainfall" value={fmt(env.rainRateMmPerHour)} unit="mm/h" tone="blue" sub={env.rainRemainingMin > 0 ? `Rain event, ${fmt(env.rainRemainingMin, 0)} min left` : 'Dry'} />
        <MetricTile label="Wind Speed" value={fmt(env.windSpeedKmh)} unit="km/h" tone="gray" />
        <MetricTile label="Light Intensity" value={fmt(env.lightIntensity, 0)} unit="klux" tone="amber" />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Effect on the digital twin">
          <ul className="m-0 list-disc pl-4 text-[12.5px]">
            {impactFor(env).map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </Panel>
        <Panel title="Simulate an environmental event">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" disabled={busy} onClick={() => void trigger({ type: 'RAIN', durationMinutes: 60 })}>
              TRIGGER RAIN (60 MIN)
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => void trigger({ type: 'HEATWAVE', durationMinutes: 180 })}>
              TRIGGER HEATWAVE (3 H)
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => void trigger({ type: 'CLEAR' })}>
              CLEAR EVENTS
            </button>
          </div>
          <p className="m-0 mt-2 text-[11.5px] text-gray">Events apply to the whole farm. The simulator must be running for plots to respond over time.</p>
        </Panel>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="m-0 text-[12px] font-semibold uppercase tracking-wider text-ink-3">History</h2>
        <RangeSelect value={range} onChange={setRange} />
      </div>
      {history.error && !history.data ? (
        <ErrorState error={history.error} onRetry={history.reload} title="Unable to load weather history" />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          <Panel title="Temperature (°C)">
            <TrendChart data={tempData} series={[{ key: 'temperature', name: 'Temperature', color: '#b3261e' }]} range={range} unit="°C" height={210} />
          </Panel>
          <Panel title="Humidity (%)">
            <TrendChart data={humidityData} series={[{ key: 'humidity', name: 'Humidity', color: '#1c6ba5' }]} range={range} unit="%" height={210} yDomain={[0, 100]} />
          </Panel>
          <Panel title="Rainfall rate (mm/h)">
            <BarSeriesChart data={rainData} series={[{ key: 'rainfall', name: 'Rainfall', color: '#1c6ba5' }]} unit="mm/h" range={range} height={210} emptyHint="No weather readings recorded in this period." />
          </Panel>
          <Panel title="Wind and light">
            <TrendChart
              data={rows.map((r) => ({ timestamp: r.timestamp, wind: r.windSpeedKmh, light: r.lightIntensity }))}
              series={[
                { key: 'wind', name: 'Wind (km/h)', color: '#6b756e' },
                { key: 'light', name: 'Light (klux)', color: '#b87a07' }
              ]}
              range={range}
              unit=""
              height={210}
            />
          </Panel>
        </div>
      )}
    </div>
  );
}
