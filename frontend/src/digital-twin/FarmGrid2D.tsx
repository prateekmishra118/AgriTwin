import { ProgressBar } from '@/components/ProgressBar';
import type { EnvironmentSnapshot, PlotSnapshot } from '@/types/api';
import { fmt } from '@/utils/format';
import { CROP_LABEL, VISUAL_LABEL, plotVisualState } from '@/utils/status';
import type { PlotVisualState } from '@/utils/status';

interface FarmGrid2DProps {
  plots: PlotSnapshot[];
  environment: EnvironmentSnapshot;
  selectedId: string | null;
  onSelect: (plot: PlotSnapshot) => void;
}

export const VISUAL_COLORS: Record<PlotVisualState, { accent: string; tint: string; text: string; symbol: string }> = {
  healthy: { accent: 'var(--color-green)', tint: '#f1f7f2', text: 'var(--color-green-deep)', symbol: '●' },
  warning: { accent: 'var(--color-amber)', tint: '#fdf6e3', text: 'var(--color-amber)', symbol: '▲' },
  critical: { accent: 'var(--color-red)', tint: '#fbeceb', text: 'var(--color-red)', symbol: '■' }
};

function moistureTone(plot: PlotSnapshot): 'green' | 'amber' | 'red' | 'blue' {
  const crop = plot.crop;
  if (!crop) return 'green';
  const m = plot.state.soilMoisture;
  if (m < crop.moistureMin - 10) return 'red';
  if (m < crop.moistureMin) return 'amber';
  if (m > crop.moistureMax) return 'blue';
  return 'green';
}

function PlotCell({ plot, raining, selected, onSelect }: { plot: PlotSnapshot; raining: boolean; selected: boolean; onSelect: () => void }) {
  const visual = plotVisualState(plot);
  const colors = VISUAL_COLORS[visual];
  const crop = plot.crop;
  const hot = crop ? plot.state.airTemperature > crop.tempMax : false;
  const irrigating = plot.irrigation.isIrrigating;

  return (
    <button
      type="button"
      onClick={onSelect}
      data-testid={`plot-cell-${plot.code}`}
      data-state={visual}
      data-irrigating={irrigating ? 'true' : 'false'}
      aria-pressed={selected}
      aria-label={`Plot ${plot.code}, ${crop ? CROP_LABEL[crop.cropType] : 'no crop'}, ${VISUAL_LABEL[visual]}`}
      className="relative flex min-h-[158px] cursor-pointer flex-col overflow-hidden p-2.5 text-left transition-colors"
      style={{
        gridRow: plot.rowIndex + 1,
        gridColumn: plot.colIndex + 1,
        background: colors.tint,
        border: `1px solid ${selected ? 'var(--color-ink)' : 'var(--color-line)'}`,
        borderLeft: `5px solid ${colors.accent}`,
        outline: selected ? '2px solid var(--color-ink)' : 'none',
        outlineOffset: -2,
        borderRadius: 2
      }}
    >
      {raining && (
        <span
          aria-hidden="true"
          className="anim-rain pointer-events-none absolute inset-0"
          style={{
            opacity: 0.35,
            backgroundImage: 'repeating-linear-gradient(105deg, transparent 0 5px, rgba(28,107,165,0.55) 5px 6px)',
            backgroundSize: '12px 28px',
            animation: 'rain-fall 0.7s linear infinite'
          }}
        />
      )}
      <div className="relative flex items-start justify-between">
        <span className="text-[13px] font-bold tracking-wide">PLOT {plot.code}</span>
        <span className="mono text-[11px] text-gray">{fmt(plot.areaHa, 1)} ha</span>
      </div>
      <div className="relative text-[12px] font-semibold tracking-wider" style={{ color: 'var(--color-ink-3)' }}>
        {crop ? CROP_LABEL[crop.cropType].toUpperCase() : 'NO CROP'}
        {crop && <span className="ml-1.5 font-normal text-gray normal-case tracking-normal">{crop.growthStage.toLowerCase()}</span>}
      </div>
      <div className="relative mt-1 text-[12px] font-bold tracking-wide" style={{ color: colors.text }}>
        {colors.symbol} {VISUAL_LABEL[visual]}
        {hot && <span className="ml-2 text-[10.5px] text-red">▲ HEAT</span>}
        {plot.alertCount > 0 && (
          <span className="mono ml-2 rounded-[2px] px-1 text-[10.5px] text-white" style={{ background: 'var(--color-red)' }}>
            {plot.alertCount} ALERT{plot.alertCount > 1 ? 'S' : ''}
          </span>
        )}
      </div>
      <div className="relative mt-auto pt-2">
        <div className="mb-0.5 flex justify-between text-[11px] text-gray">
          <span>Soil moisture</span>
          <span className="mono font-semibold text-ink">{fmt(plot.state.soilMoisture)}%</span>
        </div>
        <ProgressBar value={plot.state.soilMoisture} min={crop?.moistureMin} max={crop?.moistureMax} tone={moistureTone(plot)} />
        <div className="mono mt-1 flex justify-between text-[11px] text-gray">
          <span>{fmt(plot.state.airTemperature)}°C</span>
          <span>{fmt(plot.state.humidity, 0)}% RH</span>
          <span>pH {fmt(plot.state.soilPh, 1)}</span>
        </div>
      </div>
      {irrigating && (
        <div
          className="relative mt-1.5 flex items-center gap-1.5 px-1.5 py-0.5 text-[11px] font-semibold"
          style={{ background: 'var(--color-blue-bg)', color: 'var(--color-blue)' }}
        >
          <span aria-hidden="true" className="inline-flex gap-0.5">
            {[0, 1, 2].map((i) => (
              <span key={i} className="anim-drip inline-block" style={{ animation: `drip 1s ease-in infinite ${i * 0.25}s` }}>
                ▾
              </span>
            ))}
          </span>
          IRRIGATING
          {plot.irrigation.targetMinutes !== null && (
            <span className="mono ml-auto font-normal">
              {fmt(plot.irrigation.elapsedMinutes, 0)}/{plot.irrigation.targetMinutes} min
            </span>
          )}
        </div>
      )}
    </button>
  );
}

export function FarmGrid2D({ plots, environment, selectedId, onSelect }: FarmGrid2DProps) {
  const cols = Math.max(1, ...plots.map((p) => p.colIndex + 1));
  const raining = environment.rainRateMmPerHour > 0;
  return (
    <div
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      role="group"
      aria-label="Farm plot map"
    >
      {plots.map((plot) => (
        <PlotCell key={plot.id} plot={plot} raining={raining} selected={plot.id === selectedId} onSelect={() => onSelect(plot)} />
      ))}
    </div>
  );
}
