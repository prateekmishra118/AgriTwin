import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { toApiError } from '@/services/api';
import { getIrrigationEstimate, startIrrigation } from '@/services/endpoints';
import { useApi } from '@/hooks/useApi';
import { useTwin } from '@/hooks/useTwin';
import { fmtInt } from '@/utils/format';

interface IrrigateDialogProps {
  plot: { id: string; name: string } | null;
  onClose: () => void;
}

const DURATIONS = [5, 10, 12, 20, 30, 45, 60];

export function IrrigateDialog({ plot, onClose }: IrrigateDialogProps) {
  const { pushToast } = useTwin();
  const [minutes, setMinutes] = useState(12);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = plot !== null;
  const estimate = useApi((signal) => (open ? getIrrigationEstimate(minutes, signal) : Promise.resolve(null)), [minutes, open]);

  async function confirm() {
    if (!plot) return;
    setBusy(true);
    setError(null);
    try {
      await startIrrigation(plot.id, minutes);
      pushToast('success', `Irrigation started for ${plot.name}.`);
      onClose();
    } catch (err) {
      setError(toApiError(err).message);
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    setError(null);
    onClose();
  }

  return (
    <ConfirmDialog
      open={open}
      title="Confirm manual irrigation"
      confirmLabel="START IRRIGATION"
      busy={busy}
      confirmDisabled={!estimate.data}
      onConfirm={confirm}
      onCancel={cancel}
    >
      <p className="m-0 mb-2 text-[14px] font-semibold">Start irrigation for {plot?.name}?</p>
      <label className="label" htmlFor="irrigation-duration">
        Duration
      </label>
      <select id="irrigation-duration" className="field mb-3" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
        {DURATIONS.map((d) => (
          <option key={d} value={d}>
            {d} minutes
          </option>
        ))}
      </select>
      <dl className="kv">
        <dt>Estimated duration</dt>
        <dd className="mono">{minutes} minutes</dd>
        <dt>Estimated water usage</dt>
        <dd className="mono">{estimate.data ? `${fmtInt(estimate.data.waterUsedL)} L` : '…'}</dd>
      </dl>
      {error && (
        <div role="alert" className="mt-3 border border-red bg-red-bg px-2 py-1.5 text-[12.5px] text-red">
          {error}
        </div>
      )}
    </ConfirmDialog>
  );
}
