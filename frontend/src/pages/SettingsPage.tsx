import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { SimulatorControls } from '@/components/SimulatorControls';
import { useSettings } from '@/hooks/useSettings';
import { useTwin } from '@/hooks/useTwin';
import { MODEL_DISCLAIMER } from '@/utils/constants';
import { fmtDateTime } from '@/utils/format';

export function SettingsPage() {
  const { settings, update } = useSettings();
  const { snapshot, connection, lastSyncAt } = useTwin();
  const sim = snapshot?.simulator;

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Settings" subtitle="Display preferences are stored in this browser only." />

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Display">
          <div className="mb-3">
            <label className="label" htmlFor="rows-per-page">
              Table rows per page
            </label>
            <select id="rows-per-page" className="field" style={{ maxWidth: 160 }} value={settings.rowsPerPage} onChange={(e) => update({ rowsPerPage: Number(e.target.value) as 10 | 15 | 25 })}>
              <option value={10}>10</option>
              <option value={15}>15</option>
              <option value={25}>25</option>
            </select>
          </div>
          <label className="mb-2 flex items-center gap-2 text-[12.5px]">
            <input type="checkbox" checked={settings.sidebarCollapsed} onChange={(e) => update({ sidebarCollapsed: e.target.checked })} />
            Collapse the sidebar by default
          </label>
          <label className="flex items-center gap-2 text-[12.5px]">
            <input type="checkbox" checked={settings.showDisclaimer} onChange={(e) => update({ showDisclaimer: e.target.checked })} />
            Show the model-based estimate disclaimer on data pages
          </label>
        </Panel>

        <Panel title="Sensor simulator">
          {snapshot ? (
            <div className="flex flex-col gap-3">
              <SimulatorControls />
              <dl className="kv">
                <dt>State</dt>
                <dd>{sim?.state}</dd>
                <dt>Speed</dt>
                <dd className="mono">{sim?.speed}x</dd>
                <dt>Tick interval</dt>
                <dd className="mono">{sim?.tickIntervalMs} ms (real time)</dd>
                <dt>Ticks processed</dt>
                <dd className="mono">{sim?.tickCount}</dd>
                <dt>Simulated time</dt>
                <dd className="mono">{fmtDateTime(sim?.simTime)}</dd>
                <dt>Last error</dt>
                <dd>{sim?.lastError ?? 'None'}</dd>
              </dl>
            </div>
          ) : (
            <p className="m-0 text-[12.5px] text-gray">The digital twin is not connected. Simulator controls appear when the backend is running and seeded.</p>
          )}
        </Panel>

        <Panel title="Connection">
          <dl className="kv">
            <dt>Live stream</dt>
            <dd>{connection === 'live' ? 'Connected (WebSocket)' : connection === 'connecting' ? 'Connecting…' : 'Disconnected, retrying'}</dd>
            <dt>Last update received</dt>
            <dd className="mono">{lastSyncAt ? fmtDateTime(new Date(lastSyncAt).toISOString()) : '—'}</dd>
            <dt>API</dt>
            <dd className="mono">/api (proxied to the backend on port 4000 in development)</dd>
          </dl>
        </Panel>

        <Panel title="About AgriTwin">
          <dl className="kv">
            <dt>Operator</dt>
            <dd>Farm Operator (demo account)</dd>
            <dt>Farm</dt>
            <dd>{snapshot ? `${snapshot.farm.name}, ${snapshot.farm.location}` : '—'}</dd>
            <dt>Data</dt>
            <dd>Simulated demo farm. No physical IoT hardware is used.</dd>
          </dl>
          <p className="m-0 mt-3 text-[11.5px] text-gray">{MODEL_DISCLAIMER}</p>
        </Panel>
      </div>
    </div>
  );
}
