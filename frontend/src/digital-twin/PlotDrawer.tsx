import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/Badge';
import { Drawer } from '@/components/Drawer';
import { ErrorState, LoadingBlock } from '@/components/Feedback';
import { ProgressBar } from '@/components/ProgressBar';
import { useApi } from '@/hooks/useApi';
import { useTwin } from '@/hooks/useTwin';
import { getPlotDetail } from '@/services/endpoints';
import { fmt, fmtDateTime, fmtInt, fmtTime, humanize } from '@/utils/format';
import { CROP_LABEL, healthBadge, modeBadge, plotVisualState, riskBadge, severityBadge, VISUAL_LABEL } from '@/utils/status';
import { IrrigateDialog } from './IrrigateDialog';

interface PlotDrawerProps {
  plotId: string | null;
  onClose: () => void;
}

export function PlotDrawer({ plotId, onClose }: PlotDrawerProps) {
  const { snapshot, alertsVersion } = useTwin();
  const navigate = useNavigate();
  const [irrigateOpen, setIrrigateOpen] = useState(false);
  const plot = snapshot?.plots.find((p) => p.id === plotId) ?? null;
  const detail = useApi((signal) => (plotId ? getPlotDetail(plotId, signal) : Promise.resolve(null)), [plotId, alertsVersion]);

  const crop = plot?.crop ?? null;
  const visual = plot ? plotVisualState(plot) : 'healthy';

  return (
    <>
      <Drawer
        open={plot !== null}
        onClose={onClose}
        title={plot ? `Plot ${plot.code}${crop ? ` — ${CROP_LABEL[crop.cropType]}` : ''}` : 'Plot'}
        footer={
          plot && (
            <>
              <button type="button" className="btn" onClick={() => navigate(`/analytics?plot=${plot.id}`)}>
                VIEW HISTORY
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={plot.irrigation.isIrrigating}
                onClick={() => setIrrigateOpen(true)}
              >
                IRRIGATE
              </button>
              <button type="button" className="btn" onClick={() => navigate(`/simulation?plot=${plot.id}`)}>
                RUN SIMULATION
              </button>
            </>
          )
        }
      >
        {plot && (
          <div className="flex flex-col gap-4">
            <dl className="kv">
              <dt>Plot ID</dt>
              <dd className="mono">
                {plot.code} <span className="text-gray">({plot.id.slice(0, 8)})</span>
              </dd>
              <dt>Condition</dt>
              <dd>
                <span className={`badge ${visual === 'healthy' ? 'badge-green' : visual === 'warning' ? 'badge-amber' : 'badge-red'}`}>
                  {VISUAL_LABEL[visual]}
                </span>
              </dd>
              <dt>Crop</dt>
              <dd>{crop ? CROP_LABEL[crop.cropType] : '—'}</dd>
              <dt>Area</dt>
              <dd className="mono">{fmt(plot.areaHa, 1)} ha ({plot.soilType})</dd>
              <dt>Growth stage</dt>
              <dd>{crop ? humanize(crop.growthStage) : '—'}</dd>
              <dt>Soil moisture</dt>
              <dd>
                <span className="mono font-semibold">{fmt(plot.state.soilMoisture)}%</span>
                {crop && <span className="ml-1 text-gray">(preferred {crop.moistureMin}–{crop.moistureMax}%)</span>}
                <div className="mt-1">
                  <ProgressBar value={plot.state.soilMoisture} min={crop?.moistureMin} max={crop?.moistureMax} />
                </div>
              </dd>
              <dt>Soil temperature</dt>
              <dd className="mono">{fmt(plot.state.soilTemperature)} °C</dd>
              <dt>Soil pH</dt>
              <dd className="mono">{fmt(plot.state.soilPh, 2)}</dd>
              <dt>Air temperature</dt>
              <dd className="mono">
                {fmt(plot.state.airTemperature)} °C {crop && <span className="text-gray">(preferred {crop.tempMin}–{crop.tempMax})</span>}
              </dd>
              <dt>Humidity</dt>
              <dd className="mono">{fmt(plot.state.humidity)} %</dd>
              <dt>Rainfall</dt>
              <dd className="mono">
                {fmt(plot.state.rainfall)} mm/h <span className="text-gray">({fmt(plot.state.recentRainfallMm)} mm recent)</span>
              </dd>
              <dt>Light intensity</dt>
              <dd className="mono">{fmt(plot.state.lightIntensity)} klux</dd>
              <dt>Irrigation</dt>
              <dd>
                <Badge style={modeBadge(plot.irrigation.mode)} />{' '}
                {plot.irrigation.isIrrigating ? (
                  <span className="font-semibold text-blue">
                    IRRIGATING
                    {plot.irrigation.targetMinutes !== null &&
                      ` (${fmt(plot.irrigation.elapsedMinutes, 0)}/${plot.irrigation.targetMinutes} min)`}
                  </span>
                ) : (
                  <span className="text-gray">idle · threshold {plot.irrigation.moistureThreshold}%</span>
                )}
              </dd>
              <dt>Crop health</dt>
              <dd>
                <Badge style={healthBadge(plot.state.cropHealth)} />
              </dd>
              <dt>Risk level</dt>
              <dd>
                <Badge style={riskBadge(plot.state.riskLevel)} /> <span className="mono text-gray">stress {fmt(plot.state.stressIndex, 0)}/100</span>
              </dd>
              <dt>Estimated yield</dt>
              <dd className="mono">{crop ? `${fmtInt(crop.estimatedYieldKg)} kg` : '—'}</dd>
              <dt>Last update</dt>
              <dd className="mono">{fmtTime(plot.state.updatedAt)}</dd>
            </dl>

            <section>
              <h3 className="label">Risk analysis (model-based estimate)</h3>
              {plot.findings.length === 0 ? (
                <p className="m-0 text-[12.5px] text-gray">No stress factors detected for current conditions.</p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {plot.findings.map((f) => (
                    <li key={f.kind} className="border border-line-soft p-2">
                      <Badge style={riskBadge(f.level)} /> <span className="font-semibold">{humanize(f.kind)}</span>
                      <ul className="m-0 mt-1 list-disc pl-4 text-[12.5px]">
                        {f.reasons.map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {detail.loading && !detail.data && <LoadingBlock />}
            {detail.error && <ErrorState error={detail.error} onRetry={detail.reload} title="Unable to load plot history" />}
            {detail.data && (
              <>
                {detail.data.recommendations.length > 0 && (
                  <section>
                    <h3 className="label">Recommended actions</h3>
                    <ul className="m-0 list-none p-0">
                      {detail.data.recommendations.map((r) => (
                        <li key={r.id} className="mb-1.5 border-l-[3px] border-green bg-green-bg px-2 py-1 text-[12.5px]">
                          <strong>{r.title}:</strong> {r.action}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                <section>
                  <h3 className="label">Recent alerts</h3>
                  {detail.data.alerts.length === 0 ? (
                    <p className="m-0 text-[12.5px] text-gray">No alerts recorded for this plot.</p>
                  ) : (
                    <table className="tbl">
                      <tbody>
                        {detail.data.alerts.slice(0, 5).map((a) => (
                          <tr key={a.id}>
                            <td>
                              <Badge style={severityBadge(a.severity)} />
                            </td>
                            <td>{humanize(a.type)}</td>
                            <td className="mono text-gray">{fmtDateTime(a.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              </>
            )}
          </div>
        )}
      </Drawer>
      <IrrigateDialog plot={irrigateOpen && plot ? { id: plot.id, name: plot.name } : null} onClose={() => setIrrigateOpen(false)} />
    </>
  );
}
