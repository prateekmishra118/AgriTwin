import { useTwin } from '@/hooks/useTwin';

const COLORS = {
  info: { bg: 'var(--color-blue-bg)', border: 'var(--color-blue)', fg: 'var(--color-blue)' },
  success: { bg: 'var(--color-green-bg)', border: 'var(--color-green)', fg: 'var(--color-green-deep)' },
  warning: { bg: 'var(--color-amber-bg)', border: 'var(--color-amber)', fg: 'var(--color-amber)' },
  error: { bg: 'var(--color-red-bg)', border: 'var(--color-red)', fg: 'var(--color-red)' }
};

export function Toasts() {
  const { toasts, dismissToast } = useTwin();
  return (
    <div className="fixed bottom-3 right-3 z-[60] flex w-[340px] max-w-[calc(100vw-24px)] flex-col gap-2" aria-live="polite">
      {toasts.map((t) => {
        const c = COLORS[t.level];
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => dismissToast(t.id)}
            className="cursor-pointer text-left text-[12.5px]"
            style={{ background: c.bg, border: `1px solid ${c.border}`, borderLeft: `4px solid ${c.border}`, color: 'var(--color-ink)', padding: '7px 10px', borderRadius: 2 }}
          >
            <span style={{ color: c.fg, fontWeight: 600, textTransform: 'uppercase', fontSize: 10.5, letterSpacing: '0.05em' }}>{t.level}</span>
            <div>{t.message}</div>
          </button>
        );
      })}
    </div>
  );
}
