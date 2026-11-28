import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BarSeriesChart } from '@/charts/BarSeriesChart';
import { TrendChart } from '@/charts/TrendChart';
import { Column, DataTable } from '@/components/DataTable';
import { ErrorState, LoadingBlock } from '@/components/Feedback';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { RangeSelect } from '@/components/RangeSelect';
import { useApi } from '@/hooks/useApi';
import { useTwin } from '@/hooks/useTwin';
import { getAnalytics } from '@/services/endpoints';
import type { AnalyticsResult, CropKind, RangeValue } from '@/types/api';
import { MODEL_DISCLAIMER } from '@/utils/constants';
import { fmt, fmtDateTime, fmtLiters } from '@/utils/format';
import { CROP_LABEL, plotColor } from '@/utils/status';

type Comparison = AnalyticsResult['plotComparison'][number];
type Event = AnalyticsResult['irrigationHistory'][number];

export function AnalyticsPage() {
  const { snapshot, alertsVersion } = useTwin();
  const [search, setSearch] = useSearchParams();
  const [range, setRange] = useState<RangeValue>('24h');
  const [crop, setCrop] = useState('');
  const plotId = search.get('plot') ?? '';

  const data = useApi(
    (signal) => getAnalytics({ range, plotId: plotId || undefined, crop: crop || undefined }, signal),
    [range, plotId, crop, alertsVersion]
  );

  const result = data.data;
  const series = useMemo(
    () => (result?.meta.plots ?? []).map((p, index) => ({ key: p.code, name: `Plot ${p.code}`, color: plotColor(index) })),
    [result]
  );

  if (!snapshot) return null;

  const comparisonColumns: Column<Comparison>[] = [
    { key: 'plot', header: 'Plot', render: (c) => <strong>{c.plotName}</strong>, sortValue: (c) => c.plotCode },
    { key: 'crop', header: 'Crop', render: (c) => (c.cropType ? CROP_LABEL[c.cropType as CropKind] : '—') },
    { key: 'm', header: 'Avg Moisture', align: 'right', render: (c) => <span className="mono">{fmt(c.avgSoilMoisture)} %</span>, sortValue: (c) => c.avgSoilMoisture },
    { key: 't', header: 'Avg Air Temp', align: 'right', render: (c) => <span className="mono">{fmt(c.avgAirTemperature)} °C</span>, sortValue: (c) => c.avgAirTemperature },
    { key: 'h', header: 'Avg Health Score', align: 'right', render: (c) => <span className="mono">{fmt(c.avgHealthScore)}</span>, sortValue: (c) => c.avgHealthScore },
    { key: 'w', header: 'Water Used', align: 'right', render: (c) => <span className="mono">{fmtLiters(c.waterUsedL)}</span>, sortValue: (c) => c.waterUsedL },
    { key: 's', header: 'Stress Now', align: 'right', render: (c) => <span className="mono">{fmt(c.currentStress, 0)}</span>, sortValue: (c) => c.currentStress }
  ];

  const eventColumns: Column<Event>[] = [
    { key: 'plot', header: 'Plot', render: (e) => `Plot ${e.plotCode}`, sortValue: (e) => e.plotCode },
    { key: 'trigger', header: 'Triggered By', render: (e) => e.triggeredBy, sortValue: (e) => e.triggeredBy },
    { key: 'start', header: 'Started', render: (e) => <span className="mono">{fmtDateTime(e.startedAt)}</span>, sortValue: (e) => e.startedAt },
    { key: 'dur', header: 'Duration', align: 'right', render: (e) => <span className="mono">{e.durationMinutes === null ? '—' : `${fmt(e.durationMinutes, 0)} min`}</span>, sortValue: (e) => e.durationMinutes },
    { key: 'water', header: 'Water Used', align: 'right', render: (e) => <span className="mono">{fmtLiters(e.waterUsedL)}</span>, sortValue: (e) => e.waterUsedL }
  ];

  function setPlot(value: string) {
    const next = new URLSearchParams(search);
    if (value) next.set('plot', value);
    else next.delete('plot');
    setSearch(next, { replace: true });
  }

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Analytics" subtitle="Trends computed from stored sensor, weather and irrigation history. Nothing on this page is hard-coded." />

      <Panel noPad>
        <div className="flex flex-wrap items-center gap-3 px-3 py-2">
          <span className="flex items-center gap-2">
            <span className="label" style={{ marginBottom: 0 }}>
              Range
            </span>
            <RangeSelect value={range} onChange={setRange} />
          </span>
          <span className="flex items-center gap-2">
            <label className="label" htmlFor="an-plot" style={{ marginBottom: 0 }}>
              Plot
            </label>
            <select id="an-plot" className="field" style={{ width: 'auto' }} value={plotId} onChange={(e) => setPlot(e.target.value)}>
              <option value="">All plots</option>
              {snapshot.plots.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </span>
          <span className="flex items-center gap-2">
            <label className="label" htmlFor="an-crop" style={{ marginBottom: 0 }}>
              Crop
            </label>
            <select id="an-crop" className="field" style={{ width: 'auto' }} value={crop} onChange={(e) => setCrop(e.target.value)}>
              <option value="">All crops</option>
              {(Object.keys(CROP_LABEL) as CropKind[]).map((c) => (
                <option key={c} value={c}>
                  {CROP_LABEL[c]}
                </option>
              ))}
            </select>
          </span>
          {data.loading && <span className="text-[11.5px] text-gray">Updating…</span>}
        </div>
      </Panel>

      {data.error && !result && <ErrorState error={data.error} onRetry={data.reload} title="Unable to load analytics" />}
      {data.loading && !result && <LoadingBlock label="Loading analytics…" />}

      {result && (
        <>
          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title="Soil moisture trend (%)">
              <TrendChart data={result.soilMoistureTrend} series={series} range={range} unit="%" yDomain={[0, 100]} />
            </Panel>
            <Panel title="Air temperature trend (°C)">
              <TrendChart data={result.temperatureTrend} series={series} range={range} unit="°C" />
            </Panel>
            <Panel title="Water consumption (L per period)">
              <BarSeriesChart data={result.waterConsumption} series={series} unit="L" range={range} stacked emptyHint="No irrigation events in the selected period." />
            </Panel>
            <Panel title="Rainfall (mm per period)">
              <BarSeriesChart data={result.rainfall} series={[{ key: 'rainfallMm', name: 'Rainfall', color: '#1c6ba5' }]} unit="mm" range={range} emptyHint="No rainfall recorded in the selected period." />
            </Panel>
            <Panel title="Crop health trend (score, model-based)">
              <TrendChart data={result.cropHealthTrend} series={series} range={range} unit="" yDomain={[0, 100]} />
            </Panel>
            <Panel title="Average soil moisture by plot (%)">
              <BarSeriesChart
                data={result.plotComparison.map((c) => ({ plotCode: c.plotCode, moisture: c.avgSoilMoisture ?? 0 }))}
                series={[{ key: 'moisture', name: 'Avg soil moisture', color: '#2e7d4a' }]}
                xKey="plotCode"
                unit="%"
              />
            </Panel>
          </div>

          <Panel title="Plot comparison" noPad>
            <DataTable label="Plot comparison" columns={comparisonColumns} rows={result.plotComparison} rowKey={(c) => c.plotCode} pageSize={12} initialSort={{ key: 'plot', dir: 'asc' }} />
          </Panel>

          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title="Resource efficiency: water per hectare (L/ha)">
              <BarSeriesChart
                data={result.resourceEfficiency.map((r) => ({ plotCode: r.plotCode, litersPerHa: r.litersPerHa }))}
                series={[{ key: 'litersPerHa', name: 'Liters per hectare', color: '#1c6ba5' }]}
                xKey="plotCode"
                unit="L/ha"
                height={220}
                emptyHint="No water use in the selected period."
              />
              <table className="tbl mt-2">
                <thead>
                  <tr>
                    <th>Plot</th>
                    <th style={{ textAlign: 'right' }}>Water</th>
                    <th style={{ textAlign: 'right' }}>Health score</th>
                    <th style={{ textAlign: 'right' }}>Health per kL</th>
                  </tr>
                </thead>
                <tbody>
                  {result.resourceEfficiency.map((r) => (
                    <tr key={r.plotCode}>
                      <td>Plot {r.plotCode}</td>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {fmtLiters(r.waterUsedL)}
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {fmt(r.avgHealthScore)}
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {fmt(r.healthPerKiloLiter)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
            <Panel title="Irrigation history" noPad>
              <DataTable
                label="Irrigation history"
                columns={eventColumns}
                rows={result.irrigationHistory}
                rowKey={(e) => e.id}
                pageSize={8}
                initialSort={{ key: 'start', dir: 'desc' }}
                emptyMessage="No irrigation events in the selected period."
              />
            </Panel>
          </div>
          <p className="m-0 text-[11.5px] text-gray">{MODEL_DISCLAIMER}</p>
        </>
      )}
    </div>
  );
}
