import { useNow } from '@/hooks/useNow';
import { useTwin } from '@/hooks/useTwin';
import { secondsAgo } from '@/utils/format';

export function LiveIndicator({ showDetail = true }: { showDetail?: boolean }) {
  const { connection, lastSyncAt, snapshot } = useTwin();
  const now = useNow(1000);
  const ago = secondsAgo(lastSyncAt, now);
  const paused = snapshot?.simulator.state !== 'RUNNING';

  let color = 'var(--color-green-muted)';
  let label = 'LIVE';
  let detail = ago === null ? 'Waiting for first update…' : `Last synchronized: ${ago}s ago`;

  if (connection === 'offline') {
    color = 'var(--color-red)';
    label = 'OFFLINE';
    detail = 'Connection lost — attempting to reconnect...';
  } else if (connection === 'connecting') {
    color = 'var(--color-amber)';
    label = 'CONNECTING';
    detail = 'Connecting to the live stream…';
  } else if (paused && snapshot) {
    detail = `Simulator ${snapshot.simulator.state === 'FAULT' ? 'fault' : 'paused'} — last synchronized: ${ago ?? 0}s ago`;
  }

  return (
    <span className="inline-flex items-center gap-2" role="status" aria-live="polite">
      <span className={`dot ${connection === 'live' && !paused ? 'pulse-dot' : ''}`} style={{ color }} />
      <span className="mono text-[11.5px] font-semibold tracking-wider" style={{ color }}>
        {label}
      </span>
      {showDetail && <span className="hidden text-[11.5px] opacity-80 lg:inline">{detail}</span>}
    </span>
  );
}
