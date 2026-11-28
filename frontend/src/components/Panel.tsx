import type { ReactNode } from 'react';

interface PanelProps {
  title?: string;
  actions?: ReactNode;
  children: ReactNode;
  noPad?: boolean;
  className?: string;
}

export function Panel({ title, actions, children, noPad = false, className = '' }: PanelProps) {
  return (
    <section className={`panel ${className}`}>
      {(title || actions) && (
        <header className="panel-head">
          <span>{title}</span>
          {actions && <span className="flex items-center gap-2 normal-case tracking-normal">{actions}</span>}
        </header>
      )}
      <div className={noPad ? '' : 'panel-body'}>{children}</div>
    </section>
  );
}
