import { useMemo, useState } from 'react';
import { Badge } from '@/components/Badge';
import { Column, DataTable } from '@/components/DataTable';
import { ErrorState, LoadingBlock } from '@/components/Feedback';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { RangeSelect } from '@/components/RangeSelect';
import { SimulatorControls } from '@/components/SimulatorControls';
import { TrendChart } from '@/charts/TrendChart';
import { useApi } from '@/hooks/useApi';
import { useSettings } from '@/hooks/useSettings';
import { useTwin } from '@/hooks/useTwin';
import { toApiError } from '@/services/api';
import { getSensorReadings, injectSensorFault } from '@/services/endpoints';
import type { RangeValue, ReadingStatus, SensorKind, SensorSnapshot } from '@/types/api';
import { fmt, fmtTime } from '@/utils/format';
import { readingBadge, SENSOR_ABBR, SENSOR_LABEL } from '@/utils/status';

function decimalsFor(type: SensorKind): number {
  return type === 'SOIL_PH' ? 2 : 1;
}

export function SensorsPage() {
  const { snapshot, pushToast } = useTwin();
  const { settings } = useSettings();
  const [plotFilter, setPlotFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [range, setRange] = useState<RangeValue>('6h');

  const sensors = snapshot?.sensors ?? [];
  const rows = useMemo(
    () =>
      sensors
        .filter((s) => (plotFilter ? s.plotId === plotFilter : true))
        .filter((s) => (typeFilter ? s.type === typeFilter : true))
        .filter((s) => (statusFilter ? (s.sensorStatus === 'FAULT' ? 'CRITICAL' : s.status) === statusFilter : true)),
    [sensors, plotFilter, typeFilter, statusFilter]
  );

  const selected = sensors.find((s) => s.id === selectedId) ?? null;
  const readings = useApi((signal) => (selectedId ? getSensorReadings({ sensorId: selectedId, range }, signal) : Promise.resolve(null)), [selectedId, range]);

  if (!snapshot) return null;

  const columns: Column<SensorSnapshot>[] = [
    {
      key: 'sensor',
      header: 'Sensor',
      render: (s) => <span className="mono font-semibold">{SENSOR_ABBR[s.type]}-{s.plotCode}</span>,
      sortValue: (s) => `${SENSOR_ABBR[s.type]}-${s.plotCode}`
    },
    { key: 'plot', header: 'Plot', render: (s) => s.plotName, sortValue: (s) => s.plotCode },
    { key: 'param', header: 'Parameter', render: (s) => SENSOR_LABEL[s.type], sortValue: (s) => SENSOR_LABEL[s.type] },
    {
      key: 'value',
      header: 'Current Value',
      align: 'right',
      render: (s) => (
        <span className="mono font-semibold" style={{ color: s.sensorStatus === 'FAULT' ? 'var(--color-red)' : undefined }}>
          {fmt(s.value, decimalsFor(s.type))} {s.unit}
        </span>
      ),
      sortValue: (s) => s.value
    },
    {
      key: 'range',
      header: 'Normal Range',
      align: 'right',
      render: (s) => (
        <span className="mono text-gray">
          {s.normalMin}–{s.normalMax} {s.unit}
        </span>
      ),
      sortValue: (s) => s.normalMin
    },
    {
      key: 'status',
      header: 'Status',
      render: (s) => <Badge style={readingBadge(s.status as ReadingStatus, s.sensorStatus === 'FAULT')} />,
      sortValue: (s) => (s.sensorStatus === 'FAULT' ? 'FAULT' : s.status)
    },
    { key: 'updated', header: 'Last Update', render: (s) => <span className="mono text-gray">{fmtTime(s.timestamp)}</span>, sortValue: (s) => s.timestamp }
  ];

  async function inject() {
    if (!selected) return;
    try {
      await injectSensorFault(selected.id, 4);
    } catch (err) {
      pushToast('error', toApiError(err).message);
    }
  }

  const chartData = (readings.data?.points ?? []).map((p) => ({ timestamp: p.timestamp, value: p.value }));

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Live Sensors" subtitle="Simulated IoT readings streamed from the digital twin. Values update without a page refresh." />
      <Panel noPad>
        <div className="px-3 py-2">
          <SimulatorControls />
        </div>
      </Panel>

      <div className="grid gap-3 xl:grid-cols-[1fr_380px]">
        <Panel title={`Sensors (${rows.length} of ${sensors.length})`} noPad>
          <DataTable
            label="Live sensors"
            columns={columns}
            rows={rows}
            rowKey={(s) => s.id}
            selectedKey={selectedId}
            onSelect={(s) => setSelectedId(s.id)}
            searchText={(s) => `${SENSOR_ABBR[s.type]}-${s.plotCode} ${s.plotName} ${SENSOR_LABEL[s.type]}`}
            searchPlaceholder="Search sensor, plot, parameter…"
            pageSize={settings.rowsPerPage}
            initialSort={{ key: 'plot', dir: 'asc' }}
            toolbar={
              <>
                <select className="field" style={{ width: 'auto' }} aria-label="Filter by plot" value={plotFilter} onChange={(e) => setPlotFilter(e.target.value)}>
                  <option value="">All plots</option>
                  {snapshot.plots.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select className="field" style={{ width: 'auto' }} aria-label="Filter by parameter" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                  <option value="">All parameters</option>
                  {(Object.keys(SENSOR_LABEL) as SensorKind[]).map((t) => (
                    <option key={t} value={t}>
                      {SENSOR_LABEL[t]}
                    </option>
                  ))}
                </select>
                <select className="field" style={{ width: 'auto' }} aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="">All statuses</option>
                  <option value="NORMAL">Normal</option>
                  <option value="WARNING">Warning</option>
                  <option value="CRITICAL">Critical / fault</option>
                </select>
              </>
            }
          />
        </Panel>

        <Panel title="Sensor details" actions={selected ? <RangeSelect value={range} onChange={setRange} /> : undefined}>
          {!selected ? (
            <p className="m-0 text-[12.5px] text-gray">Select a sensor row to inspect its details and historical readings.</p>
          ) : (
            <div className="flex flex-col gap-3">
              <dl className="kv" style={{ gridTemplateColumns: '120px 1fr' }}>
                <dt>Sensor</dt>
                <dd className="mono">
                  {SENSOR_ABBR[selected.type]}-{selected.plotCode}
                </dd>
                <dt>Parameter</dt>
                <dd>{SENSOR_LABEL[selected.type]}</dd>
                <dt>Plot</dt>
                <dd>{selected.plotName}</dd>
                <dt>Current value</dt>
                <dd className="mono font-semibold">
                  {fmt(selected.value, decimalsFor(selected.type))} {selected.unit}
                </dd>
                <dt>Normal range</dt>
                <dd className="mono">
                  {selected.normalMin}–{selected.normalMax} {selected.unit}
                </dd>
                <dt>Status</dt>
                <dd>
                  <Badge style={readingBadge(selected.status, selected.sensorStatus === 'FAULT')} />
                </dd>
                <dt>Last update</dt>
                <dd className="mono">{fmtTime(selected.timestamp)}</dd>
              </dl>
              {selected.sensorStatus === 'FAULT' && (
                <div role="alert" className="border border-red bg-red-bg px-2 py-1.5 text-[12.5px] text-red">
                  The latest reading was rejected as implausible. The digital twin is using the last validated value.
                </div>
              )}
              {readings.loading && !readings.data && <LoadingBlock label="Loading history…" />}
              {readings.error && <ErrorState error={readings.error} onRetry={readings.reload} title="Unable to load history" />}
              {readings.data && (
                <TrendChart
                  data={chartData}
                  series={[{ key: 'value', name: SENSOR_LABEL[selected.type], color: '#2e7d4a' }]}
                  range={range}
                  unit={selected.unit}
                  height={200}
                  band={{ min: selected.normalMin, max: selected.normalMax }}
                />
              )}
              <button type="button" className="btn btn-sm self-start" onClick={() => void inject()}>
                INJECT SENSOR FAULT (DEMO)
              </button>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
