import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { LoadingBlock } from '@/components/Feedback';
import { SettingsProvider } from '@/context/SettingsContext';
import { TwinProvider } from '@/context/TwinContext';
import { AppShell } from '@/layouts/AppShell';
import { DashboardPage } from '@/pages/DashboardPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { TwinPage } from '@/pages/TwinPage';

const SensorsPage = lazy(() => import('@/pages/SensorsPage').then((m) => ({ default: m.SensorsPage })));
const CropsPage = lazy(() => import('@/pages/CropsPage').then((m) => ({ default: m.CropsPage })));
const IrrigationPage = lazy(() => import('@/pages/IrrigationPage').then((m) => ({ default: m.IrrigationPage })));
const WeatherPage = lazy(() => import('@/pages/WeatherPage').then((m) => ({ default: m.WeatherPage })));
const AnalyticsPage = lazy(() => import('@/pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })));
const SimulationPage = lazy(() => import('@/pages/SimulationPage').then((m) => ({ default: m.SimulationPage })));
const AlertsPage = lazy(() => import('@/pages/AlertsPage').then((m) => ({ default: m.AlertsPage })));
const SettingsPage = lazy(() => import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));

function Lazy({ children }: { children: JSX.Element }) {
  return <Suspense fallback={<LoadingBlock />}>{children}</Suspense>;
}

export default function App() {
  return (
    <BrowserRouter>
      <SettingsProvider>
        <TwinProvider>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<DashboardPage />} />
              <Route path="twin" element={<TwinPage />} />
              <Route path="sensors" element={<Lazy><SensorsPage /></Lazy>} />
              <Route path="crops" element={<Lazy><CropsPage /></Lazy>} />
              <Route path="irrigation" element={<Lazy><IrrigationPage /></Lazy>} />
              <Route path="weather" element={<Lazy><WeatherPage /></Lazy>} />
              <Route path="analytics" element={<Lazy><AnalyticsPage /></Lazy>} />
              <Route path="simulation" element={<Lazy><SimulationPage /></Lazy>} />
              <Route path="alerts" element={<Lazy><AlertsPage /></Lazy>} />
              <Route path="settings" element={<Lazy><SettingsPage /></Lazy>} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </TwinProvider>
      </SettingsProvider>
    </BrowserRouter>
  );
}
