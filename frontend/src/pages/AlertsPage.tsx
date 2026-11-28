import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/Badge';
import { Column, DataTable } from '@/components/DataTable';
import { Drawer } from '@/components/Drawer';
import { ErrorState, LoadingBlock } from '@/components/Feedback';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { useApi } from '@/hooks/useApi';
import { useSettings } from '@/hooks/useSettings';
import { useTwin } from '@/hooks/useTwin';
import { toApiError } from '@/services/api';
import { acknowledgeAlert, getAlert, getAlerts, resolveAlert } from '@/services/endpoints';
import type { AlertListItem } from '@/types/api';
import { fmt, fmtDateTime, humanize } from '@/utils/format';
import { alertStatusBadge, severityBadge } from '@/utils/status';

const ALERT_TYPES = [
  'LOW_SOIL_MOISTURE',
  'HIGH_TEMPERATURE',
  'HIGH_HUMIDITY',
  'LOW_WATER_RESERVE',
  'EXCESSIVE_WATER_USE',
  'CROP_STRESS',
  'ABNORMAL_SENSOR_READING'
];

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}

export function AlertsPage() {
  const { snapshot, alertsVersion, pushToast } = useTwin();
  const { settings } = useSettings();
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState('OPEN');
  const [severity, setSeverity] = useState('');
  const [plotId, setPlotId] = useState('');
  const [type, setType] = useState('');
  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const search = useDebounced(searchText, 300);
  const selectedId = params.get('alert');

  const query = { status: status || undefined, severity: severity || undefined, plotId: plotId || undefined, type: type || undefined, search: search || undefined, sortBy, sortDir, page, pageSize: settings.rowsPerPage };
  const list = useApi((signal) => getAlerts(query, signal), [JSON.stringify(query), alertsVersion, refresh]);
  const detail = useApi((signal) => (selectedId ? getAlert(selectedId, signal) : Promise.resolve(null)), [selectedId, alertsVersion, refresh]);

  function resetPage<T>(setter: (v: T) => void) {
    return (v: T) => {
      setter(v);
      setPage(1);
    };
  }

  function select(id: string | null) {
    const next = new URLSearchParams(params);
    if (id) next.set('alert', id);
    else next.delete('alert');
    setParams(next, { replace: true });
  }

  async function act(kind: 'ack' | 'resolve') {
    if (!selectedId) return;
    setBusy(true);
    try {
      if (kind === 'ack') await acknowledgeAlert(selectedId);
      else await resolveAlert(selectedId);
      pushToast('success', kind === 'ack' ? 'Alert acknowledged.' : 'Alert resolved.');
      setRefresh((r) => r + 1);
    } catch (err) {
      pushToast('error', toApiError(err).message);
    } finally {
      setBusy(false);
    }
  }

  const columns: Column<AlertListItem>[] = [
    { key: 'severity', header: 'Severity', sortable: true, render: (a) => <Badge style={severityBadge(a.severity)} /> },
    { key: 'plot', header: 'Plot', render: (a) => a.plot.name },
    { key: 'alert', header: 'Alert', render: (a) => <span title={a.message}>{humanize(a.type)}</span> },
    { key: 'value', header: 'Value', align: 'right', render: (a) => <span className="mono">{a.value === null || a.value === undefined ? '—' : fmt(a.value)}</span> },
    { key: 'createdAt', header: 'Time', sortable: true, render: (a) => <span className="mono text-gray">{fmtDateTime(a.createdAt)}</span> },
    { key: 'status', header: 'Status', sortable: true, render: (a) => <Badge style={alertStatusBadge(a.status)} /> }
  ];

  const counts = list.data?.counts;
  const alert = detail.data;

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Alert Center" subtitle="Alerts raised by the digital twin's rule-based monitoring. Acknowledge to take ownership, resolve when handled." />

      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { label: 'Critical', value: counts?.critical ?? 0, color: 'var(--color-red)' },
          { label: 'Warning', value: counts?.warning ?? 0, color: 'var(--color-amber)' },
          { label: 'Info', value: counts?.info ?? 0, color: 'var(--color-blue)' },
          { label: 'Open total', value: counts?.open ?? 0, color: 'var(--color-ink-2)' }
        ].map((c) => (
          <div key={c.label} className="panel px-3 py-2" style={{ borderLeft: `3px solid ${c.color}` }}>
            <div className="label" style={{ marginBottom: 0 }}>
              {c.label}
            </div>
            <div className="mono text-[22px] font-semibold">{c.value}</div>
          </div>
        ))}
      </div>

      <Panel title="Alerts" noPad>
        <div className="flex flex-wrap items-center gap-2 border-b border-line-soft px-3 py-2">
          <input type="search" className="field" style={{ maxWidth: 220 }} placeholder="Search alerts…" aria-label="Search alerts" value={searchText} onChange={(e) => resetPage(setSearchText)(e.target.value)} />
          <select className="field" style={{ width: 'auto' }} aria-label="Filter by status" value={status} onChange={(e) => resetPage(setStatus)(e.target.value)}>
            <option value="">All statuses</option>
            <option value="OPEN">Open (active + acknowledged)</option>
            <option value="ACTIVE">Active</option>
            <option value="ACKNOWLEDGED">Acknowledged</option>
            <option value="RESOLVED">Resolved</option>
          </select>
          <select className="field" style={{ width: 'auto' }} aria-label="Filter by severity" value={severity} onChange={(e) => resetPage(setSeverity)(e.target.value)}>
            <option value="">All severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="WARNING">Warning</option>
            <option value="INFO">Info</option>
          </select>
          <select className="field" style={{ width: 'auto' }} aria-label="Filter by plot" value={plotId} onChange={(e) => resetPage(setPlotId)(e.target.value)}>
            <option value="">All plots</option>
            {(snapshot?.plots ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select className="field" style={{ width: 'auto' }} aria-label="Filter by alert type" value={type} onChange={(e) => resetPage(setType)(e.target.value)}>
            <option value="">All types</option>
            {ALERT_TYPES.map((t) => (
              <option key={t} value={t}>
                {humanize(t)}
              </option>
            ))}
          </select>
        </div>
        {list.error && !list.data ? (
          <div className="p-3">
            <ErrorState error={list.error} onRetry={list.reload} title="Unable to load alerts" />
          </div>
        ) : (
          <DataTable
            label="Alerts"
            columns={columns}
            rows={list.data?.items ?? []}
            rowKey={(a) => a.id}
            selectedKey={selectedId}
            onSelect={(a) => select(a.id)}
            pageSize={settings.rowsPerPage}
            emptyMessage={list.loading ? 'Loading alerts…' : 'No alerts match the current filters.'}
            server={{
              sortKey: sortBy,
              sortDir,
              onSortChange: (key, dir) => {
                setSortBy(key);
                setSortDir(dir);
                setPage(1);
              },
              page,
              total: list.data?.total ?? 0,
              onPageChange: setPage
            }}
          />
        )}
      </Panel>

      <Drawer
        open={selectedId !== null}
        onClose={() => select(null)}
        title="Alert details"
        footer={
          alert && (
            <>
              <button type="button" className="btn" disabled={busy || alert.status !== 'ACTIVE'} onClick={() => void act('ack')}>
                ACKNOWLEDGE
              </button>
              <button type="button" className="btn btn-primary" disabled={busy || alert.status === 'RESOLVED'} onClick={() => void act('resolve')}>
                RESOLVE
              </button>
            </>
          )
        }
      >
        {detail.loading && !alert && <LoadingBlock />}
        {detail.error && <ErrorState error={detail.error} onRetry={detail.reload} title="Unable to load alert" />}
        {alert && (
          <div className="flex flex-col gap-4">
            <div>
              <Badge style={severityBadge(alert.severity)} /> <Badge style={alertStatusBadge(alert.status)} />
              <p className="m-0 mt-2 text-[13.5px] font-semibold">{alert.message}</p>
            </div>
            <dl className="kv">
              <dt>Alert type</dt>
              <dd>{humanize(alert.type)}</dd>
              <dt>Affected plot</dt>
              <dd>{alert.plot.name}</dd>
              <dt>Cause</dt>
              <dd>{alert.cause ?? '—'}</dd>
              <dt>Trigger condition</dt>
              <dd>{alert.trigger ?? '—'}</dd>
              <dt>Value</dt>
              <dd className="mono">{alert.value === null || alert.value === undefined ? '—' : fmt(alert.value)}</dd>
              <dt>Raised</dt>
              <dd className="mono">{fmtDateTime(alert.createdAt)}</dd>
              <dt>Acknowledged</dt>
              <dd className="mono">{alert.acknowledgedAt ? fmtDateTime(alert.acknowledgedAt) : '—'}</dd>
              <dt>Resolved</dt>
              <dd className="mono">{alert.resolvedAt ? fmtDateTime(alert.resolvedAt) : '—'}</dd>
            </dl>
            {alert.currentReadings && (
              <section>
                <h3 className="label">Current readings for this plot</h3>
                <dl className="kv" style={{ gridTemplateColumns: '130px 1fr' }}>
                  <dt>Soil moisture</dt>
                  <dd className="mono">{fmt(alert.currentReadings.soilMoisture)} %</dd>
                  <dt>Air temperature</dt>
                  <dd className="mono">{fmt(alert.currentReadings.airTemperature)} °C</dd>
                  <dt>Humidity</dt>
                  <dd className="mono">{fmt(alert.currentReadings.humidity)} %</dd>
                  <dt>Stress index</dt>
                  <dd className="mono">{fmt(alert.currentReadings.stressIndex, 0)} / 100</dd>
                </dl>
              </section>
            )}
            <section>
              <h3 className="label">Recommended action</h3>
              {alert.recommendations.length === 0 ? (
                <p className="m-0 text-[12.5px] text-gray">No recommendation attached to this alert.</p>
              ) : (
                alert.recommendations.map((r) => (
                  <div key={r.id} className="mb-1.5 border-l-[3px] border-green bg-green-bg px-2 py-1 text-[12.5px]">
                    <strong>{r.title}:</strong> {r.action}
                  </div>
                ))
              )}
            </section>
            <section>
              <h3 className="label">Alert history (same plot and type)</h3>
              {alert.history.length === 0 ? (
                <p className="m-0 text-[12.5px] text-gray">No earlier occurrences.</p>
              ) : (
                <table className="tbl">
                  <tbody>
                    {alert.history.map((h) => (
                      <tr key={h.id}>
                        <td className="mono">{fmtDateTime(h.createdAt)}</td>
                        <td>
                          <Badge style={severityBadge(h.severity)} />
                        </td>
                        <td>
                          <Badge style={alertStatusBadge(h.status)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>
        )}
      </Drawer>
    </div>
  );
}
