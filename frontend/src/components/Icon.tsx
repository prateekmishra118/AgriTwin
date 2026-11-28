export type IconName =
  | 'dashboard'
  | 'twin'
  | 'sensors'
  | 'crops'
  | 'irrigation'
  | 'weather'
  | 'analytics'
  | 'simulation'
  | 'alerts'
  | 'settings'
  | 'menu'
  | 'collapse'
  | 'expand'
  | 'droplet'
  | 'user';

const PATHS: Record<IconName, string> = {
  dashboard: 'M3 3h7v7H3zM14 3h7v4h-7zM14 10h7v11h-7zM3 13h7v8H3z',
  twin: 'M3 3h18v18H3zM3 12h18M12 3v18',
  sensors: 'M12 20a1 1 0 100-2 1 1 0 000 2zM8.5 15.5a5 5 0 017 0M5.5 12.5a9 9 0 0113 0M2.5 9.5a13 13 0 0119 0',
  crops: 'M12 21V9M12 9C12 5 9 3 5 3c0 4 2 6 7 6zM12 13c0-3 2.5-5 7-5 0 4-2.5 6-7 5z',
  irrigation: 'M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z',
  weather: 'M7 18a4 4 0 010-8 5.5 5.5 0 0110.5 1.5A3.5 3.5 0 0117 18zM8 21l1-2M12 21l1-2M16 21l1-2',
  analytics: 'M3 3v18h18M7 15l4-5 3 3 5-7',
  simulation: 'M9 3h6M10 3v6L4.5 19a2 2 0 001.8 3h11.4a2 2 0 001.8-3L14 9V3M7.5 15h9',
  alerts: 'M12 3l10 18H2zM12 10v5M12 18v.5',
  settings: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
  menu: 'M3 6h18M3 12h18M3 18h18',
  collapse: 'M15 6l-6 6 6 6',
  expand: 'M9 6l6 6-6 6',
  droplet: 'M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0'
};

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
