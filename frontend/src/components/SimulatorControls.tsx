import { useState } from 'react';
import { pauseSimulator, resetSimulator, setSimulatorSpeed, startSimulator } from '@/services/endpoints';
import { toApiError } from '@/services/api';
import { useTwin } from '@/hooks/useTwin';
import { simulatorBadge } from '@/utils/status';
import type { SimulatorStatus } from '@/types/api';
import { Badge } from './Badge';
import { ConfirmDialog } from './ConfirmDialog';
import { Segmented } from './Segmented';

const SPEEDS = [
  { value: '1', label: '1x' },
  { value: '2', label: '2x' },
  { value: '5', label: '5x' },
  { value: '10', label: '10x' }
];

export function SimulatorControls({ compact = false }: { compact?: boolean }) {
  const { snapshot, pushToast, setSimulatorStatus } = useTwin();
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const sim = snapshot?.simulator;

  async function run(name: string, action: () => Promise<SimulatorStatus>) {
    setBusy(name);
    try {
      setSimulatorStatus(await action());
    } catch (err) {
      pushToast('error', toApiError(err).message);
    } finally {
      setBusy(null);
      setConfirmReset(false);
    }
  }

  const disabled = !sim || busy !== null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5">
        {!compact && <span className="label" style={{ marginBottom: 0 }}>Sensor simulator</span>}
        {sim ? <Badge style={simulatorBadge(sim.state)} dot /> : <span className="text-gray">—</span>}
      </span>
      <button type="button" className="btn btn-sm btn-primary" disabled={disabled || sim?.state === 'RUNNING'} onClick={() => void run('start', startSimulator)}>
        ▶ START
      </button>
      <button type="button" className="btn btn-sm" disabled={disabled || sim?.state !== 'RUNNING'} onClick={() => void run('pause', pauseSimulator)}>
        ❚❚ PAUSE
      </button>
      <button type="button" className="btn btn-sm" disabled={disabled} onClick={() => setConfirmReset(true)}>
        ↺ RESET
      </button>
      <span className="inline-flex items-center gap-1.5">
        {!compact && <span className="label" style={{ marginBottom: 0 }}>Speed</span>}
        <Segmented
          ariaLabel="Simulation speed"
          options={SPEEDS}
          value={String(sim?.speed ?? 1)}
          disabled={disabled}
          onChange={(v) => void run('speed', () => setSimulatorSpeed(Number(v)))}
        />
      </span>
      <ConfirmDialog
        open={confirmReset}
        title="Reset simulator"
        confirmLabel="RESET SIMULATOR"
        danger
        busy={busy === 'reset'}
        onConfirm={() => run('reset', resetSimulator)}
        onCancel={() => setConfirmReset(false)}
      >
        Reset the digital twin to its initial state? Current plot readings, irrigation runs and open alerts will be restored to the values the server started with.
      </ConfirmDialog>
    </div>
  );
}
