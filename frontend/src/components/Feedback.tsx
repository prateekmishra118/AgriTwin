import { ApiClientError } from '@/services/api';
import { useTwin } from '@/hooks/useTwin';

export function LoadingBlock({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-8 text-[12.5px] text-gray">
      <span className="dot pulse-dot" style={{ color: 'var(--color-green)' }} />
      {label}
    </div>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="py-8 text-center">
      <div className="text-[13px] font-semibold">{title}</div>
      {hint && <div className="mt-1 text-[12px] text-gray">{hint}</div>}
    </div>
  );
}

interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  title?: string;
}

export function ErrorState({ error, onRetry, title = 'Unable to load data' }: ErrorStateProps) {
  const { initializeTwin } = useTwin();
  const apiError = error instanceof ApiClientError ? error : null;
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : 'Unexpected error.';

  let hint: string | null = null;
  if (apiError?.kind === 'network' || apiError?.kind === 'timeout') {
    hint = 'Start the backend with "npm run dev" from the project folder, then retry.';
  } else if (apiError?.status === 503) {
    hint = 'The digital twin is not initialized. Make sure the database is running and seeded (npm run db:seed), then initialize.';
  }

  return (
    <div role="alert" className="border border-red bg-red-bg p-3" style={{ borderRadius: 2 }}>
      <div className="text-[13px] font-semibold text-red">{title}</div>
      <div className="mt-1 text-[12.5px]">{message}</div>
      {hint && <div className="mt-1 text-[12px] text-ink-3">{hint}</div>}
      <div className="mt-2 flex gap-2">
        {onRetry && (
          <button type="button" className="btn btn-sm" onClick={onRetry}>
            RETRY
          </button>
        )}
        {apiError?.status === 503 && (
          <button type="button" className="btn btn-sm btn-primary" onClick={() => void initializeTwin()}>
            INITIALIZE DIGITAL TWIN
          </button>
        )}
      </div>
    </div>
  );
}
