import { Suspense, lazy, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { LoadingBlock } from '@/components/Feedback';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { Segmented } from '@/components/Segmented';
import { FarmGrid2D, VISUAL_COLORS } from '@/digital-twin/FarmGrid2D';
import { PlotDrawer } from '@/digital-twin/PlotDrawer';
import { useTwin } from '@/hooks/useTwin';
import { fmt } from '@/utils/format';
import { VISUAL_LABEL } from '@/utils/status';
import type { PlotVisualState } from '@/utils/status';

const Farm3D = lazy(() => import('@/digital-twin/Farm3D'));

type ViewMode = '2d' | '3d';

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function TwinPage() {
  const { snapshot } = useTwin();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<ViewMode>('2d');
  const selectedId = params.get('plot');

  if (!snapshot) return null;
  const { plots, environment, farm } = snapshot;
  const canUse3D = webglAvailable();

  function select(id: string | null) {
    const next = new URLSearchParams(params);
    if (id) next.set('plot', id);
    else next.delete('plot');
    setParams(next, { replace: true });
  }

  const fallback2D = (
    <div className="p-3">
      <div role="alert" className="mb-3 border border-amber bg-amber-bg px-2 py-1.5 text-[12.5px]">
        The 3D view could not be started on this device. Showing the 2D farm view instead.
      </div>
      <FarmGrid2D plots={plots} environment={environment} selectedId={selectedId} onSelect={(p) => select(p.id)} />
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="Farm Digital Twin"
        subtitle={`${farm.name} — live virtual representation of every plot. Click a plot to inspect it.`}
        actions={
          <Segmented
            ariaLabel="Farm view"
            value={view}
            onChange={(v) => setView(v)}
            options={[
              { value: '2d', label: '2D FARM VIEW' },
              { value: '3d', label: '3D FARM VIEW' }
            ]}
          />
        }
      />

      <div className="grid gap-3 xl:grid-cols-[1fr_280px]">
        <Panel title="Farm map" noPad>
          {view === '2d' ? (
            <div className="p-3">
              <FarmGrid2D plots={plots} environment={environment} selectedId={selectedId} onSelect={(p) => select(p.id)} />
            </div>
          ) : !canUse3D ? (
            fallback2D
          ) : (
            <ErrorBoundary fallback={fallback2D}>
              <Suspense fallback={<LoadingBlock label="Loading 3D view…" />}>
                <Farm3D plots={plots} environment={environment} selectedId={selectedId} onSelect={(p) => select(p.id)} />
              </Suspense>
            </ErrorBoundary>
          )}
        </Panel>

        <div className="flex flex-col gap-3">
          <Panel title="Legend">
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[12.5px]">
              {(['healthy', 'warning', 'critical'] as PlotVisualState[]).map((state) => (
                <li key={state} className="flex items-center gap-2">
                  <span style={{ color: VISUAL_COLORS[state].accent }}>{VISUAL_COLORS[state].symbol}</span>
                  <strong>{VISUAL_LABEL[state]}</strong>
                  <span className="text-gray">
                    {state === 'healthy' ? 'Within normal limits' : state === 'warning' ? 'Attention needed' : 'Immediate action'}
                  </span>
                </li>
              ))}
              <li className="flex items-center gap-2 text-blue">
                <span>▾</span>
                <strong>IRRIGATING</strong>
                <span className="text-gray">Water applied now</span>
              </li>
            </ul>
          </Panel>
          <Panel title="Environment now">
            <dl className="kv" style={{ gridTemplateColumns: '110px 1fr' }}>
              <dt>Temperature</dt>
              <dd className="mono">{fmt(environment.temperature)} °C</dd>
              <dt>Humidity</dt>
              <dd className="mono">{fmt(environment.humidity, 0)} %</dd>
              <dt>Rainfall</dt>
              <dd className="mono">{fmt(environment.rainRateMmPerHour)} mm/h</dd>
              <dt>Light</dt>
              <dd className="mono">{fmt(environment.lightIntensity, 0)} klux</dd>
            </dl>
            <p className="m-0 mt-2 text-[11.5px] text-gray">Rain overlays appear on the map while it is raining. Plot colours follow the twin&apos;s model-based risk estimate.</p>
          </Panel>
        </div>
      </div>

      <PlotDrawer plotId={selectedId && plots.some((p) => p.id === selectedId) ? selectedId : null} onClose={() => select(null)} />
    </div>
  );
}
