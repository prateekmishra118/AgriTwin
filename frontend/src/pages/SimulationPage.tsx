import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/Badge';
import { Column, DataTable } from '@/components/DataTable';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState, LoadingBlock } from '@/components/Feedback';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { useApi } from '@/hooks/useApi';
import { useTwin } from '@/hooks/useTwin';
import { ParamControl } from '@/simulation/ParamControl';
import { ResultsTable } from '@/simulation/ResultsTable';
import { toApiError } from '@/services/api';
import { applySimulation, createSimulation, getSimulationContext, getSimulations, runSimulation } from '@/services/endpoints';
import type { SimulationRecord } from '@/types/api';
import { MODEL_DISCLAIMER } from '@/utils/constants';
import { fmt, fmtDateTime, signed } from '@/utils/format';

interface Params {
  temperatureChange: number;
  rainfallChange: number;
  irrigationLevel: number;
  humidityChange: number;
  overrideOn: boolean;
  overrideValue: number;
  horizonHours: number;
}

const BASE: Params = {
  temperatureChange: 0,
  rainfallChange: 0,
  irrigationLevel: 50,
  humidityChange: 0,
  overrideOn: false,
  overrideValue: 50,
  horizonHours: 24
};

export function SimulationPage() {
  const { snapshot, pushToast } = useTwin();
  const [search, setSearch] = useSearchParams();
  const plots = snapshot?.plots ?? [];
  const requested = search.get('plot');
  const plotId = plots.find((p) => p.id === requested)?.id ?? plots[0]?.id ?? '';

  const [params, setParams] = useState<Params>(BASE);
  const [result, setResult] = useState<SimulationRecord | null>(null);
  const [ranKey, setRanKey] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [confirmApply, setConfirmApply] = useState(false);
  const [applying, setApplying] = useState(false);

  const ctx = useApi((signal) => (plotId ? getSimulationContext(plotId, signal) : Promise.resolve(null)), [plotId]);
  const history = useApi((signal) => getSimulations(plotId || undefined, signal), [plotId, result?.id, result?.status]);

  const ctxData = ctx.data;
  useEffect(() => {
    if (!ctxData) return;
    setParams({ ...BASE, irrigationLevel: ctxData.defaultIrrigationLevel, overrideValue: Math.round(ctxData.current.soilMoisture) });
    setResult(null);
    setRanKey(null);
    setRunError(null);
  }, [ctxData?.plot.id]);

  if (!snapshot) return null;

  const plot = plots.find((p) => p.id === plotId);
  const paramsKey = JSON.stringify({ plotId, ...params });
  const stale = result !== null && result.status !== 'APPLIED' && ranKey !== paramsKey;

  function patch(update: Partial<Params>) {
    setParams((p) => ({ ...p, ...update }));
  }

  function reset() {
    if (!ctxData) return;
    setParams({ ...BASE, irrigationLevel: ctxData.defaultIrrigationLevel, overrideValue: Math.round(ctxData.current.soilMoisture) });
    setResult(null);
    setRanKey(null);
    setRunError(null);
  }

  async function run() {
    setRunning(true);
    setRunError(null);
    try {
      const created = await createSimulation({
        plotId,
        name: `${plot?.name ?? 'Plot'} scenario`,
        temperatureChange: params.temperatureChange,
        rainfallChange: params.rainfallChange,
        irrigationLevel: params.irrigationLevel,
        soilMoistureOverride: params.overrideOn ? params.overrideValue : null,
        humidityChange: params.humidityChange,
        horizonHours: params.horizonHours
      });
      const ran = await runSimulation(created.id);
      setResult(ran);
      setRanKey(paramsKey);
    } catch (err) {
      setRunError(toApiError(err).message);
    } finally {
      setRunning(false);
    }
  }

  async function apply() {
    if (!result) return;
    setApplying(true);
    try {
      const applied = await applySimulation(result.id);
      setResult(applied);
      pushToast('success', `Scenario applied to ${plot?.name ?? 'the plot'}.`);
      ctx.reload();
    } catch (err) {
      pushToast('error', toApiError(err).message);
    } finally {
      setApplying(false);
      setConfirmApply(false);
    }
  }

  const historyColumns: Column<SimulationRecord>[] = [
    { key: 'name', header: 'Scenario', render: (s) => s.name },
    {
      key: 'status',
      header: 'Status',
      render: (s) => <Badge style={{ label: s.status, className: s.status === 'APPLIED' ? 'badge-green' : s.status === 'RUN' ? 'badge-blue' : 'badge-gray' }} />
    },
    { key: 'irr', header: 'Irrigation', align: 'right', render: (s) => <span className="mono">{s.parameters.irrigationLevel}%</span> },
    { key: 'temp', header: 'Temp Δ', align: 'right', render: (s) => <span className="mono">{signed(s.parameters.temperatureChange)}°C</span> },
    { key: 'rain', header: 'Rain Δ', align: 'right', render: (s) => <span className="mono">{signed(s.parameters.rainfallChange, 0)} mm</span> },
    { key: 'created', header: 'Created', render: (s) => <span className="mono text-gray">{fmtDateTime(s.createdAt)}</span> }
  ];

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Simulation Lab" subtitle="Test what-if scenarios on a plot. Running a simulation never changes the real digital twin; only a confirmed Apply does." />

      <div className="grid gap-3 lg:grid-cols-[360px_1fr]">
        <Panel title="Scenario parameters">
          <label className="label" htmlFor="sim-plot">
            Plot
          </label>
          <select
            id="sim-plot"
            className="field mb-3"
            value={plotId}
            onChange={(e) => {
              const next = new URLSearchParams(search);
              next.set('plot', e.target.value);
              setSearch(next, { replace: true });
            }}
          >
            {plots.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          {ctx.loading && !ctxData && <LoadingBlock />}
          {ctx.error && <ErrorState error={ctx.error} onRetry={ctx.reload} title="Unable to load scenario defaults" />}
          {ctxData && (
            <>
              <div className="mb-3 border border-line-soft bg-[#f4f6f3] px-2 py-1.5 text-[12px]">
                Now: soil moisture <strong className="mono">{fmt(ctxData.current.soilMoisture)}%</strong>, air <strong className="mono">{fmt(ctxData.current.airTemperature)}°C</strong>, irrigation{' '}
                <strong>{ctxData.irrigationMode}</strong>
              </div>
              <ParamControl id="sim-temp" label="Temperature change" unit="°C" min={-10} max={10} step={0.5} value={params.temperatureChange} onChange={(v) => patch({ temperatureChange: v })} />
              <ParamControl
                id="sim-rain"
                label="Rainfall change"
                unit="mm"
                min={-50}
                max={50}
                step={1}
                value={params.rainfallChange}
                onChange={(v) => patch({ rainfallChange: v })}
                hint={`Expected rainfall over the horizon: ${fmt(ctxData.expectedRainfallMm)} mm`}
              />
              <ParamControl
                id="sim-irrigation"
                label="Irrigation level"
                unit="%"
                min={0}
                max={100}
                step={5}
                value={params.irrigationLevel}
                onChange={(v) => patch({ irrigationLevel: v })}
                hint={`Current plan: ${ctxData.defaultIrrigationLevel}% (${ctxData.irrigationMode})`}
              />
              <ParamControl id="sim-humidity" label="Humidity change" unit="%" min={-30} max={30} step={1} value={params.humidityChange} onChange={(v) => patch({ humidityChange: v })} />
              <div className="mb-3">
                <label className="flex items-center gap-2 text-[12.5px]">
                  <input type="checkbox" checked={params.overrideOn} onChange={(e) => patch({ overrideOn: e.target.checked })} />
                  Override starting soil moisture
                </label>
                {params.overrideOn && (
                  <ParamControl id="sim-moisture" label="Soil moisture" unit="%" min={0} max={100} step={1} value={params.overrideValue} onChange={(v) => patch({ overrideValue: v })} />
                )}
              </div>
              <label className="label" htmlFor="sim-horizon">
                Projection horizon
              </label>
              <select id="sim-horizon" className="field mb-3" value={params.horizonHours} onChange={(e) => patch({ horizonHours: Number(e.target.value) })}>
                <option value={12}>12 hours</option>
                <option value={24}>24 hours</option>
                <option value={48}>48 hours</option>
              </select>
              <div className="flex gap-2">
                <button type="button" className="btn" onClick={reset} disabled={running}>
                  RESET
                </button>
                <button type="button" className="btn btn-primary flex-1" onClick={() => void run()} disabled={running || !ctxData}>
                  {running ? 'RUNNING…' : 'RUN SIMULATION'}
                </button>
              </div>
              {runError && (
                <div role="alert" className="mt-3 border border-red bg-red-bg px-2 py-1.5 text-[12.5px] text-red">
                  {runError}
                </div>
              )}
            </>
          )}
        </Panel>

        <div className="flex flex-col gap-3">
          <Panel title="Simulation results" noPad>
            {!result ? (
              <p className="m-0 p-4 text-[12.5px] text-gray">Set the scenario parameters and press RUN SIMULATION. Results compare the current state, the unchanged baseline trajectory, and your scenario.</p>
            ) : (
              <>
                {stale && (
                  <div className="border-b border-amber bg-amber-bg px-3 py-1.5 text-[12px] text-amber">Parameters changed since this run. Run the simulation again before applying.</div>
                )}
                <ResultsTable metrics={result.metrics} horizonHours={result.horizonHours} />
                <p className="m-0 border-t border-line-soft px-3 py-1.5 text-[11.5px] text-gray">
                  Soil moisture is the projected end value; Water Usage is the total over the horizon; Crop Stress and Risk show the peak; Crop Health and Yield use the average stress.
                </p>
              </>
            )}
          </Panel>

          {result && (
            <>
              <Panel title="Impact analysis">
                <ul className="m-0 list-disc pl-4 text-[12.5px]">
                  {result.impactReasons.map((r) => (
                    <li key={r} className="mb-1">
                      {r}
                    </li>
                  ))}
                </ul>
              </Panel>
              <Panel title="Recommended action">
                <div className="border-l-[3px] border-green bg-green-bg px-3 py-2 text-[13px] font-medium">{result.recommendedAction}</div>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={result.status !== 'RUN' || stale}
                    onClick={() => setConfirmApply(true)}
                  >
                    APPLY SCENARIO
                  </button>
                  <span className="text-[11.5px] text-gray">
                    {result.status === 'APPLIED' ? 'This scenario has been applied to the live digital twin.' : 'Applying changes the real digital twin and requires confirmation.'}
                  </span>
                </div>
              </Panel>
            </>
          )}
          <p className="m-0 text-[11.5px] text-gray">{MODEL_DISCLAIMER}</p>
        </div>
      </div>

      <Panel title="Recent scenarios" noPad>
        <DataTable
          label="Recent scenarios"
          columns={historyColumns}
          rows={history.data ?? []}
          rowKey={(s) => s.id}
          pageSize={8}
          emptyMessage={history.loading ? 'Loading…' : 'No scenarios yet for this plot.'}
        />
      </Panel>

      <ConfirmDialog
        open={confirmApply}
        title="Apply scenario to the live digital twin"
        confirmLabel="APPLY TO DIGITAL TWIN"
        danger
        busy={applying}
        onConfirm={apply}
        onCancel={() => setConfirmApply(false)}
      >
        <p className="m-0 mb-2">
          This will modify the real state of <strong>{plot?.name}</strong>:
        </p>
        {result && (
          <ul className="m-0 list-disc pl-4 text-[12.5px]">
            {result.parameters.soilMoistureOverride !== null && <li>Soil moisture is set to {fmt(result.parameters.soilMoistureOverride)}%.</li>}
            <li>{result.parameters.irrigationLevel <= 0 ? 'Irrigation mode is set to OFF.' : `Irrigation mode is set to AUTO with a threshold matching the ${result.parameters.irrigationLevel}% plan.`}</li>
            {(result.parameters.temperatureChange !== 0 || result.parameters.humidityChange !== 0 || result.parameters.rainfallChange > 0) && (
              <li>A 24-hour microclimate offset is applied (temperature {signed(result.parameters.temperatureChange)}°C, humidity {signed(result.parameters.humidityChange, 0)}%, extra rain {fmt(Math.max(0, result.parameters.rainfallChange), 0)} mm).</li>
            )}
          </ul>
        )}
      </ConfirmDialog>
    </div>
  );
}
