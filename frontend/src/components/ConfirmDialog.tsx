import { useEffect } from 'react';
import type { ReactNode } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  confirmDisabled?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = 'CANCEL',
  danger = false,
  busy = false,
  confirmDisabled = false,
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3" style={{ background: 'rgba(23,37,29,0.45)' }}>
      <div role="dialog" aria-modal="true" aria-label={title} className="panel w-full max-w-[440px]" style={{ boxShadow: '0 12px 32px rgba(0,0,0,0.25)' }}>
        <header className="panel-head" style={{ padding: '9px 14px' }}>
          {title}
        </header>
        <div className="p-3.5 text-[13px]">{children}</div>
        <footer className="flex justify-end gap-2 border-t border-line bg-[#f4f6f3] p-3">
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={() => void onConfirm()}
            disabled={busy || confirmDisabled}
          >
            {busy ? 'WORKING…' : confirmLabel}
          </button>
        </footer>
      </div>
    </div>
  );
}
