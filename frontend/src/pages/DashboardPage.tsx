import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/Badge';
import { Column, DataTable } from '@/components/DataTable';
import { ErrorState } from '@/components/Feedback';
import { MetricTile } from '@/components/MetricTile';
import { Panel } from '@/components/Panel';
import { ProgressBar } from '@/components/ProgressBar';
import { SimulatorControls } from '@/components/SimulatorControls';
import { useApi } from '@/hooks/useApi';
import { useNow } from '@/hooks/useNow';
import { useTwin } from '@/hooks/useTwin';
import { getAlerts } from '@/services/endpoints';
import type { AlertListItem, PlotSnapshot } from '@/types/api';
import { fmt, fmtDateTime, fmtInt, fmtLiters, humanize, secondsAgo } from '@/utils/format';
import { CROP_LABEL, healthBadge, modeBadge, riskBadge, severityBadge, simulatorBadge } from '@/utils/status';

const TONE_CLASS: Record<string, string> = {
  HEALTHY: 'badge-green',
  GOOD: 'badge-green',
  LOW: 'badge-green',
  ATTENTION: 'badge-amber',
  FAIR: 'badge-amber',
  MODERATE: 'badge-amber',
  CRITICAL: 'badge-red',
  POOR: 'badge-red',
  HIGH: 'badge-red'
};

function StatusValue({ value }: { value: string }) {
  return <span className={`badge ${TONE_CLASS[value] ?? 'badge-gray'}`}>{value}</span>;
}

export function DashboardPage() {
  const { snapshot, connection, lastSyncAt, alertsVersion } = useTwin();
  const navigate = useNavigate();
  const now = useNow(1000);
  const alerts = useApi((signal) => getAlerts({ status: 'OPEN', pageSize: 5, sortBy: 'severity', sortDir: 'asc' }, signal), [alertsVersion]);

  if (!snapshot) return null;
  const { farm, plots, environment, simulator } = snapshot;
  const ago = secondsAgo(lastSyncAt, now);
  const online = connection === 'live';

  const plotColumns: Column<PlotSnapshot>[] = [
    { key: 'plot', header: 'Plot', render: (p) => <strong>{p.name}</strong>, sortValue: (p) => p.code },
    { key: 'crop', header: 'Crop', render: (p) => (p.crop ? CROP_LABEL[p.crop.cropType] : '—'), sortValue: (p) => p.crop?.cropType ?? '' },
    {
      key: 'moisture',
      header: 'Soil Moisture',
      align: 'right',
      render: (p) => <span className="mono">{fmt(p.state.soilMoisture)}%</span>,
      sortValue: (p) => p.state.soilMoisture
    },
    {
      key: 'temp',
      header: 'Air Temp',
      align: 'right',
      render: (p) => <span className="mono">{fmt(p.state.airTemperature)}°C</span>,
      sortValue: (p) => p.state.airTemperature
    },
    { key: 'health', header: 'Crop Health', render: (p) => <Badge style={healthBadge(p.state.cropHealth)} />, sortValue: (p) => p.state.cropHealth },
    { key: 'risk', header: 'Risk', render: (p) => <Badge style={riskBadge(p.state.riskLevel)} />, sortValue: (p) => p.state.stressIndex },
    {
      key: 'irrigation',
      header: 'Irrigation',
      render: (p) => (
        <span className="inline-flex items-center gap-1.5">
          <Badge style={modeBadge(p.irrigation.mode)} />
          {p.irrigation.isIrrigating && <span className="text-[11px] font-semibold text-blue">ACTIVE</span>}
        </span>
      ),
      sortValue: (p) => p.irrigation.mode
    },
    {
      key: 'alerts',
      header: 'Alerts',
      align: 'right',
      render: (p) => <span className={`mono ${p.alertCount > 0 ? 'font-semibold text-red' : 'text-gray'}`}>{p.alertCount}</span>,
      sortValue: (p) => p.alertCount
    }
  ];

  const alertColumns: Column<AlertListItem>[] = [
    { key: 'sev', header: 'Severity', render: (a) => <Badge style={severityBadge(a.severity)} /> },
    { key: 'plot', header: 'Plot', render: (a) => a.plot.name },
    { key: 'alert', header: 'Alert', render: (a) => humanize(a.type) },
    { key: 'time', header: 'Time', render: (a) => <span className="mono text-gray">{fmtDateTime(a.createdAt)}</span> }
  ];

  return (
    <div className="flex flex-col gap-3">
      <Panel noPad>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <div className="text-[20px] font-bold tracking-[0.2em]">AGRI TWIN</div>
            <div className="text-[12.5px] text-gray">Smart Agriculture Digital Twin — {farm.name}, {farm.location}</div>
          </div>
          <div className="flex flex-col gap-0.5 text-[12.5px] md:items-end">
            <span className="font-semibold" style={{ color: online ? 'var(--color-green-deep)' : 'var(--color-red)' }}>
              <span className={`dot ${online && simulator.state === 'RUNNING' ? 'pulse-dot' : ''}`} /> DIGITAL TWIN {online ? 'ONLINE' : 'OFFLINE'}
            </span>
            <span className="text-gray">Last synchronized: {ago === null ? '—' : `${ago} seconds ago`}</span>
            <span className="text-gray">
              Sensor Simulator: <Badge style={simulatorBadge(simulator.state)} />
            </span>
          </div>
        </div>
        <div className="border-t border-line bg-[#f4f6f3] px-4 py-2">
          <SimulatorControls />
        </div>
      </Panel>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricTile label="Farm Area" value={fmt(farm.totalAreaHa, 1)} unit="ha" sub="Open farm twin" to="/twin" tone="green" />
        <MetricTile label="Plots" value={farm.plotCount} sub="Monitored zones" to="/twin" tone="green" />
        <MetricTile
          label="Healthy Crops"
          value={`${farm.healthyCrops} / ${farm.plotCount}`}
          sub="Model-based estimate"
          to="/crops"
          tone={farm.healthyCrops === farm.plotCount ? 'green' : 'amber'}
        />
        <MetricTile label="Water Usage Today" value={fmtLiters(farm.waterUsedTodayL)} sub={`Reservoir ${fmt(farm.reservoirPercent, 0)}%`} to="/irrigation" tone="blue" />
        <MetricTile
          label="Active Alerts"
          value={farm.activeAlerts}
          sub="Open and acknowledged"
          to="/alerts"
          tone={farm.activeAlerts === 0 ? 'green' : 'red'}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Farm Status">
          <dl className="kv">
            <dt>Overall Condition</dt>
            <dd>
              <StatusValue value={farm.overallCondition} />
            </dd>
            <dt>Soil Condition</dt>
            <dd>
              <StatusValue value={farm.soilCondition} />
            </dd>
            <dt>Water Availability</dt>
            <dd>
              <span className="mono font-semibold">{fmt(farm.reservoirPercent, 0)}%</span>
              <div className="mt-1 max-w-[220px]">
                <ProgressBar value={farm.reservoirPercent} tone={farm.reservoirPercent < 30 ? 'red' : 'blue'} />
              </div>
            </dd>
            <dt>Irrigation</dt>
            <dd>
              <span className="badge badge-blue">{farm.irrigationMode}</span>
            </dd>
            <dt>Crop Stress</dt>
            <dd>
              <StatusValue value={farm.cropStress} />
            </dd>
            <dt>Sensor Connectivity</dt>
            <dd className="mono font-semibold">{fmt(farm.sensorConnectivityPercent, 0)}%</dd>
          </dl>
        </Panel>

        <Panel title="Environment" actions={<button type="button" className="btn btn-sm" onClick={() => navigate('/weather')}>DETAILS</button>}>
          <dl className="kv">
            <dt>Temperature</dt>
            <dd className="mono">{fmt(environment.temperature)} °C</dd>
            <dt>Humidity</dt>
            <dd className="mono">{fmt(environment.humidity, 0)} %</dd>
            <dt>Rainfall</dt>
            <dd className="mono">
              {fmt(environment.rainRateMmPerHour)} mm/h
              {environment.rainRemainingMin > 0 && <span className="ml-2 badge badge-blue">RAIN EVENT</span>}
            </dd>
            <dt>Wind speed</dt>
            <dd className="mono">{fmt(environment.windSpeedKmh)} km/h</dd>
            <dt>Light intensity</dt>
            <dd className="mono">{fmt(environment.lightIntensity, 0)} klux</dd>
            {environment.heatwaveRemainingMin > 0 && (
              <>
                <dt>Event</dt>
                <dd>
                  <span className="badge badge-red">HEATWAVE</span>
                </dd>
              </>
            )}
          </dl>
        </Panel>
      </div>

      <Panel title="Plot Status" noPad actions={<button type="button" className="btn btn-sm" onClick={() => navigate('/twin')}>OPEN FARM TWIN</button>}>
        <DataTable
          label="Plot status"
          columns={plotColumns}
          rows={plots}
          rowKey={(p) => p.id}
          onSelect={(p) => navigate(`/twin?plot=${p.id}`)}
          initialSort={{ key: 'plot', dir: 'asc' }}
          pageSize={12}
        />
      </Panel>

      <Panel title="Open Alerts" noPad actions={<button type="button" className="btn btn-sm" onClick={() => navigate('/alerts')}>ALERT CENTER</button>}>
        {alerts.error && !alerts.data ? (
          <div className="p-3">
            <ErrorState error={alerts.error} onRetry={alerts.reload} title="Unable to load alerts" />
          </div>
        ) : (
          <DataTable
            label="Open alerts"
            columns={alertColumns}
            rows={alerts.data?.items ?? []}
            rowKey={(a) => a.id}
            onSelect={(a) => navigate(`/alerts?alert=${a.id}`)}
            emptyMessage={alerts.loading ? 'Loading alerts…' : 'No open alerts. All plots are within normal limits.'}
          />
        )}
      </Panel>
      <div className="text-[11.5px] text-gray">Total irrigation water applied to date: {fmtInt(plots.reduce((s, p) => s + p.irrigation.waterUsedTotalL, 0))} L. Crop health and risk values are model-based estimates from simulated data.</div>
    </div>
  );
}
