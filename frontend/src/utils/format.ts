export function fmt(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return value.toFixed(decimals);
}

export function fmtInt(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return Math.round(value).toLocaleString('en-IN');
}

export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-GB', { hour12: false });
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} ${d.toLocaleTimeString('en-GB', { hour12: false })}`;
}

export function fmtAxisTime(iso: string, range: string): string {
  const d = new Date(iso);
  if (range === '7d') return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function secondsAgo(fromMs: number | null, nowMs: number): number | null {
  if (fromMs === null) return null;
  return Math.max(0, Math.round((nowMs - fromMs) / 1000));
}

export function humanize(value: string): string {
  const text = value.replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function fmtLiters(liters: number | null | undefined): string {
  if (liters === null || liters === undefined) return '—';
  return liters >= 10000 ? `${(liters / 1000).toFixed(1)} kL` : `${Math.round(liters).toLocaleString('en-IN')} L`;
}

export function signed(value: number, decimals = 1): string {
  const r = Number(value.toFixed(decimals));
  return `${r > 0 ? '+' : ''}${r}`;
}
