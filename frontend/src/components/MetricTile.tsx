import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';

interface MetricTileProps {
  label: string;
  value: ReactNode;
  unit?: string;
  sub?: ReactNode;
  to?: string;
  tone?: 'green' | 'amber' | 'red' | 'blue' | 'gray';
}

const BORDER = {
  green: 'var(--color-green)',
  amber: 'var(--color-amber)',
  red: 'var(--color-red)',
  blue: 'var(--color-blue)',
  gray: 'var(--color-gray)'
};

export function MetricTile({ label, value, unit, sub, to, tone = 'green' }: MetricTileProps) {
  const content = (
    <div
      className="panel block h-full px-3 py-2 transition-colors hover:bg-[#f5f8f4]"
      style={{ borderLeft: `3px solid ${BORDER[tone]}` }}
    >
      <div className="label" style={{ marginBottom: 2 }}>
        {label}
      </div>
      <div className="flex items-baseline gap-1">
        <span className="mono text-[22px] font-semibold leading-none">{value}</span>
        {unit && <span className="text-[12px] text-gray">{unit}</span>}
      </div>
      {sub && <div className="mt-1 text-[11.5px] text-gray">{sub}</div>}
    </div>
  );
  if (!to) return content;
  return (
    <Link to={to} className="block no-underline text-inherit" aria-label={`${label}: open details`}>
      {content}
    </Link>
  );
}
