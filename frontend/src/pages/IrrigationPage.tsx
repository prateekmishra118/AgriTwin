import { useState } from 'react';
import { Badge } from '@/components/Badge';
import { Column, DataTable } from '@/components/DataTable';
import { ErrorState } from '@/components/Feedback';
import { MetricTile } from '@/components/MetricTile';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { IrrigateDialog } from '@/digital-twin/IrrigateDialog';
import { useApi } from '@/hooks/useApi';
import { useSettings } from '@/hooks/useSettings';
import { useTwin } from '@/hooks/useTwin';
import { toApiError } from '@/services/api';
import { getIrrigation, setIrrigationMode, stopIrrigation } from '@/services/endpoints';
import type { IrrigationEventRow, IrrigationMode, PlotSnapshot } from '@/types/api';
import { fmt, fmtDateTime, fmtLiters } from '@/utils/format';
import { CROP_LABEL } from '@/utils/status';

function ThresholdEditor({ plot, disabled, onApply }: { plot: PlotSnapshot; disabled: boolean; onApply: (value: number) => void }) {
  const [value, setValue] = useState(String(plot.irrigation.moistureThreshold));
  const parsed = Number(value);
  const valid = value.trim() !== '' && !Number.isNaN(parsed) && parsed >= 5 && parsed <= 95;
  const changed = valid && parsed !== plot.irrigation.moistureThreshold;
  return (
    <span className="inline-flex items-center gap-1">
      <input
        type="number"
        className="field mono"
        style={{ width: 64, padding: '2px 5px' }}
        min={5}
        max={95}
        aria-label={`Moisture threshold for ${plot.name}`}
        value={value}
        disabled={disabled}
        onChange={(e) => setValue(e.target.value)}
      />
      <span className="text-gray">%</span>
      {changed && (
        <button type="button" className="btn btn-sm" disabled={disabled} onClick={() => onApply(parsed)}>
          SET
        </button>
      )}
    </span>
  );
}

export function IrrigationPage() {
  const { snapshot, pushToast } = useTwin();
  const { settings } = useSettings();
  const [irrigatePlot, setIrrigatePlot] = useState<{ id: string; name: string } | null>(null);
  const [busyPlot, setBusyPlot] = useState<string | null>(null);

  const plots = snapshot?.plots ?? [];
  const activeKey = plots
    .filter((p) => p.irrigation.isIrrigating)
    .map((p) => p.id)
    .join(',');
  const overview = useApi((signal) => getIrrigation(signal), [activeKey]);

  if (!snapshot) return null;
  const { farm } = snapshot;

  async function change(plot: PlotSnapshot, mode: IrrigationMode, threshold?: number) {
    setBusyPlot(plot.id);
    try {
      await setIrrigationMode(plot.id, mode, threshold);
    } catch (err) {
      pushToast('error', toApiError(err).message);
    } finally {
      setBusyPlot(null);
    }
  }

  async function stop(plot: PlotSnapshot) {
    setBusyPlot(plot.id);
    try {
      await stopIrrigation(plot.id);
    } catch (err) {
      pushToast('error', toApiError(err).message);
    } finally {
      setBusyPlot(null);
    }
  }

  const zoneColumns: Column<PlotSnapshot>[] = [
    {
      key: 'plot',
      header: 'Plot',
      render: (p) => (
        <span>
          <strong>{p.name}</strong> <span className="text-gray">{p.crop ? CROP_LABEL[p.crop.cropType] : ''}</span>
        </span>
      ),
      sortValue: (p) => p.code
    },
    {
      key: 'mode',
      header: 'Irrigation Mode',
      render: (p) => (
        <select
          className="field"
          style={{ width: 110, padding: '2px 5px' }}
          aria-label={`Irrigation mode for ${p.name}`}
          value={p.irrigation.mode}
          disabled={busyPlot === p.id}
          onChange={(e) => void change(p, e.target.value as IrrigationMode)}
        >
          <option value="OFF">OFF</option>
          <option value="AUTO">AUTO</option>
          <option value="MANUAL">MANUAL</option>
        </select>
      ),
      sortValue: (p) => p.irrigation.mode
    },
    {
      key: 'moisture',
      header: 'Current Moisture',
      align: 'right',
      render: (p) => <span className="mono">{fmt(p.state.soilMoisture)}%</span>,
      sortValue: (p) => p.state.soilMoisture
    },
    {
      key: 'threshold',
      header: 'Threshold',
      render: (p) => (
        <ThresholdEditor
          key={`${p.id}-${p.irrigation.moistureThreshold}`}
          plot={p}
          disabled={busyPlot === p.id}
          onApply={(v) => void change(p, p.irrigation.mode, v)}
        />
      )
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) =>
        p.irrigation.isIrrigating ? (
          <span className="badge badge-blue">
            <span className="dot pulse-dot" /> IRRIGATING
            {p.irrigation.targetMinutes !== null && (
              <span className="mono font-normal">
                {' '}
                {fmt(p.irrigation.elapsedMinutes, 0)}/{p.irrigation.targetMinutes} min
              </span>
            )}
          </span>
        ) : (
          <Badge style={{ label: p.irrigation.mode === 'OFF' ? 'OFF' : 'IDLE', className: 'badge-gray' }} />
        ),
      sortValue: (p) => (p.irrigation.isIrrigating ? 0 : 1)
    },
    {
      key: 'water',
      header: 'Water Used',
      align: 'right',
      render: (p) => <span className="mono">{fmtLiters(p.irrigation.waterUsedTotalL)}</span>,
      sortValue: (p) => p.irrigation.waterUsedTotalL
    },
    {
      key: 'action',
      header: 'Action',
      render: (p) =>
        p.irrigation.isIrrigating ? (
          <button type="button" className="btn btn-sm btn-danger" disabled={busyPlot === p.id} onClick={() => void stop(p)}>
            STOP
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={p.irrigation.mode === 'OFF' || busyPlot === p.id}
            title={p.irrigation.mode === 'OFF' ? 'Switch the mode to AUTO or MANUAL first' : undefined}
            onClick={() => setIrrigatePlot({ id: p.id, name: p.name })}
          >
            IRRIGATE
          </button>
        )
    }
  ];

  const eventColumns: Column<IrrigationEventRow>[] = [
    { key: 'plot', header: 'Plot', render: (e) => e.plotName, sortValue: (e) => e.plotCode },
    { key: 'trigger', header: 'Triggered By', render: (e) => <span className={`badge ${e.triggeredBy === 'AUTO' ? 'badge-green' : 'badge-blue'}`}>{e.triggeredBy}</span>, sortValue: (e) => e.triggeredBy },
    { key: 'start', header: 'Started', render: (e) => <span className="mono">{fmtDateTime(e.startedAt)}</span>, sortValue: (e) => e.startedAt },
    { key: 'end', header: 'Ended', render: (e) => <span className="mono">{e.endedAt ? fmtDateTime(e.endedAt) : 'in progress'}</span>, sortValue: (e) => e.endedAt },
    { key: 'dur', header: 'Duration', align: 'right', render: (e) => <span className="mono">{e.durationMinutes === null ? '—' : `${fmt(e.durationMinutes, 0)} min`}</span>, sortValue: (e) => e.durationMinutes },
    { key: 'water', header: 'Water Used', align: 'right', render: (e) => <span className="mono">{fmtLiters(e.waterUsedL)}</span>, sortValue: (e) => e.waterUsedL }
  ];

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Irrigation" subtitle="Per-plot irrigation control. Manual runs require confirmation and update the digital twin in real time." />

      <div className="grid gap-3 sm:grid-cols-3">
        <MetricTile label="Water Reservoir" value={fmt(farm.reservoirPercent, 0)} unit="%" sub={`Capacity ${fmtLiters(farm.reservoirCapacityL)}`} tone={farm.reservoirPercent < 30 ? 'red' : 'blue'} />
        <MetricTile label="Water Used Today" value={fmtLiters(farm.waterUsedTodayL)} sub="All plots" tone="blue" />
        <MetricTile label="Irrigating Now" value={snapshot.plots.filter((p) => p.irrigation.isIrrigating).length} sub={`of ${snapshot.plots.length} zones`} tone="green" />
      </div>

      <Panel title="Irrigation zones" noPad>
        <DataTable
          label="Irrigation zones"
          columns={zoneColumns}
          rows={plots}
          rowKey={(p) => p.id}
          pageSize={12}
          initialSort={{ key: 'plot', dir: 'asc' }}
        />
      </Panel>

      <Panel title="Irrigation history" noPad>
        {overview.error && !overview.data ? (
          <div className="p-3">
            <ErrorState error={overview.error} onRetry={overview.reload} title="Unable to load irrigation history" />
          </div>
        ) : (
          <DataTable
            label="Irrigation history"
            columns={eventColumns}
            rows={overview.data?.events ?? []}
            rowKey={(e) => e.id}
            pageSize={settings.rowsPerPage}
            initialSort={{ key: 'start', dir: 'desc' }}
            searchText={(e) => `${e.plotName} ${e.triggeredBy}`}
            searchPlaceholder="Search plot or trigger…"
            emptyMessage={overview.loading ? 'Loading history…' : 'No irrigation events recorded yet.'}
          />
        )}
      </Panel>

      <IrrigateDialog plot={irrigatePlot} onClose={() => setIrrigatePlot(null)} />
    </div>
  );
}
