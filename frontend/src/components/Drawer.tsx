import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

interface DrawerProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}

export function Drawer({ open, title, onClose, children, footer, width = 460 }: DrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="overlay"
            className="fixed inset-0 z-40"
            style={{ background: 'rgba(23,37,29,0.28)' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.aside
            key="drawer"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="fixed bottom-0 right-0 top-0 z-50 flex flex-col border-l border-line bg-panel"
            style={{ width: `min(${width}px, 100vw)`, boxShadow: '-6px 0 18px rgba(0,0,0,0.12)' }}
            initial={{ x: 28, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 28, opacity: 0 }}
            transition={{ duration: 0.16 }}
          >
            <header className="panel-head" style={{ padding: '10px 14px' }}>
              <span>{title}</span>
              <button ref={closeRef} type="button" className="btn btn-sm" onClick={onClose} aria-label="Close panel">
                CLOSE ✕
              </button>
            </header>
            <div className="flex-1 overflow-y-auto p-3.5">{children}</div>
            {footer && <footer className="flex flex-wrap gap-2 border-t border-line bg-[#f4f6f3] p-3">{footer}</footer>}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
