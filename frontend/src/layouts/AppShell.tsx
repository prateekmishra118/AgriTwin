import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ErrorState, LoadingBlock } from '@/components/Feedback';
import { Icon } from '@/components/Icon';
import type { IconName } from '@/components/Icon';
import { LiveIndicator } from '@/components/LiveIndicator';
import { SimulatorControls } from '@/components/SimulatorControls';
import { Toasts } from '@/components/Toasts';
import { useSettings } from '@/hooks/useSettings';
import { useTwin } from '@/hooks/useTwin';
import { fmtTime } from '@/utils/format';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
}

const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: 'dashboard', end: true },
  { to: '/twin', label: 'Farm Digital Twin', icon: 'twin' },
  { to: '/sensors', label: 'Live Sensors', icon: 'sensors' },
  { to: '/crops', label: 'Crops', icon: 'crops' },
  { to: '/irrigation', label: 'Irrigation', icon: 'irrigation' },
  { to: '/weather', label: 'Weather', icon: 'weather' },
  { to: '/analytics', label: 'Analytics', icon: 'analytics' },
  { to: '/simulation', label: 'Simulation Lab', icon: 'simulation' },
  { to: '/alerts', label: 'Alerts', icon: 'alerts' },
  { to: '/settings', label: 'Settings', icon: 'settings' }
];

function SidebarNav({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { snapshot } = useTwin();
  const alertCount = snapshot?.farm.activeAlerts ?? 0;
  return (
    <nav aria-label="Main navigation" className="flex flex-col py-2">
      {NAV.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          title={collapsed ? item.label : undefined}
          className="flex items-center gap-2.5 px-3.5 py-2 text-[13px] no-underline"
          style={({ isActive }) => ({
            color: isActive ? '#fff' : 'rgba(255,255,255,0.72)',
            background: isActive ? 'var(--color-sidebar-2)' : 'transparent',
            borderLeft: `3px solid ${isActive ? 'var(--color-green-muted)' : 'transparent'}`,
            fontWeight: isActive ? 600 : 500,
            justifyContent: collapsed ? 'center' : 'flex-start'
          })}
        >
          <Icon name={item.icon} />
          {!collapsed && <span className="flex-1">{item.label}</span>}
          {item.to === '/alerts' && alertCount > 0 && (
            <span
              className="mono rounded-[2px] px-1.5 text-[11px] font-semibold"
              style={{ background: 'var(--color-red)', color: '#fff' }}
              aria-label={`${alertCount} open alerts`}
            >
              {alertCount}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export function AppShell() {
  const { snapshot, connection, loadError, loading, reload } = useTwin();
  const { settings, update } = useSettings();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setDrawerOpen(false), [location.pathname]);

  const collapsed = settings.sidebarCollapsed;
  const onSettings = location.pathname.startsWith('/settings');

  let body;
  if (snapshot || onSettings) {
    body = <Outlet />;
  } else if (loading) {
    body = <LoadingBlock label="Connecting to the digital twin…" />;
  } else {
    body = <ErrorState error={loadError ?? 'The digital twin has not loaded.'} onRetry={reload} title="Digital twin unavailable" />;
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-11 shrink-0 items-center gap-3 px-3 text-white" style={{ background: 'var(--color-ink)', borderBottom: '2px solid var(--color-green-deep)' }}>
        <button
          type="button"
          className="cursor-pointer border-0 bg-transparent p-1 text-white md:hidden"
          aria-label="Open navigation"
          onClick={() => setDrawerOpen(true)}
        >
          <Icon name="menu" size={20} />
        </button>
        <button
          type="button"
          className="hidden cursor-pointer border-0 bg-transparent p-1 text-white md:inline-flex"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={() => update({ sidebarCollapsed: !collapsed })}
        >
          <Icon name={collapsed ? 'expand' : 'collapse'} size={18} />
        </button>
        <div className="flex items-baseline gap-2">
          <span className="text-[15px] font-bold tracking-[0.22em]">AGRITWIN</span>
          <span className="hidden text-[11px] opacity-70 sm:inline">Smart Agriculture Digital Twin</span>
        </div>
        <div className="ml-auto flex items-center gap-4">
          <LiveIndicator />
          {snapshot && (
            <span className="mono hidden text-[11.5px] opacity-80 xl:inline" title="Simulated farm time">
              SIM {fmtTime(snapshot.simTime)}
            </span>
          )}
          <span className="hidden items-center gap-1.5 text-[12px] opacity-90 sm:inline-flex">
            <Icon name="user" size={15} /> Farm Operator
          </span>
          <NavLink to="/settings" className="text-white opacity-80 hover:opacity-100" aria-label="Settings">
            <Icon name="settings" size={17} />
          </NavLink>
        </div>
      </header>

      {connection === 'offline' && (
        <div role="alert" className="px-3 py-1 text-[12px] font-semibold" style={{ background: 'var(--color-red)', color: '#fff' }}>
          Connection lost — attempting to reconnect... Displayed values may be out of date.
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <aside
          className="hidden shrink-0 overflow-y-auto md:block"
          style={{ width: collapsed ? 52 : 214, background: 'var(--color-sidebar)', transition: 'width 0.15s ease' }}
        >
          <SidebarNav collapsed={collapsed} />
        </aside>

        {drawerOpen && (
          <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
            <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.4)' }} onClick={() => setDrawerOpen(false)} />
            <aside className="absolute bottom-0 left-0 top-0 w-[240px] overflow-y-auto" style={{ background: 'var(--color-sidebar)' }}>
              <div className="px-3.5 py-3 text-[13px] font-bold tracking-[0.2em] text-white">AGRITWIN</div>
              <SidebarNav collapsed={false} onNavigate={() => setDrawerOpen(false)} />
            </aside>
          </div>
        )}

        <main className="min-w-0 flex-1 overflow-y-auto p-3 md:p-4">
          {snapshot && (
            <div className="mb-3 md:hidden">
              <SimulatorControls compact />
            </div>
          )}
          <ErrorBoundary label="This page failed to render">{body}</ErrorBoundary>
        </main>
      </div>
      <Toasts />
    </div>
  );
}
