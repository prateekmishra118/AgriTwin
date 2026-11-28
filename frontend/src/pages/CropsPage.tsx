import { useMemo, useState } from 'react';
import { Badge } from '@/components/Badge';
import { Column, DataTable } from '@/components/DataTable';
import { Drawer } from '@/components/Drawer';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { ProgressBar } from '@/components/ProgressBar';
import { useSettings } from '@/hooks/useSettings';
import { useTwin } from '@/hooks/useTwin';
import type { PlotSnapshot } from '@/types/api';
import { MODEL_DISCLAIMER } from '@/utils/constants';
import { fmt, fmtDate, fmtInt, humanize } from '@/utils/format';
import { CROP_LABEL, healthBadge, riskBadge } from '@/utils/status';

export function CropsPage() {
  const { snapshot } = useTwin();
  const { settings } = useSettings();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const rows = useMemo(() => (snapshot?.plots ?? []).filter((p) => p.crop !== null), [snapshot]);
  if (!snapshot) return null;

  const simNow = new Date(snapshot.simTime).getTime();
  const daysToHarvest = (p: PlotSnapshot) =>
    p.crop ? Math.max(0, Math.round((new Date(p.crop.expectedHarvestDate).getTime() - simNow) / 86400000)) : 0;
  const selected = rows.find((p) => p.id === selectedId) ?? null;

  const columns: Column<PlotSnapshot>[] = [
    { key: 'plot', header: 'Plot', render: (p) => <strong>{p.name}</strong>, sortValue: (p) => p.code },
    { key: 'crop', header: 'Crop', render: (p) => CROP_LABEL[p.crop!.cropType], sortValue: (p) => p.crop!.cropType },
    { key: 'stage', header: 'Growth Stage', render: (p) => humanize(p.crop!.growthStage), sortValue: (p) => p.crop!.growthStage },
    { key: 'planted', header: 'Planted', render: (p) => <span className="mono">{fmtDate(p.crop!.plantingDate)}</span>, sortValue: (p) => p.crop!.plantingDate },
    {
      key: 'harvest',
      header: 'Expected Harvest',
      render: (p) => (
        <span className="mono">
          {fmtDate(p.crop!.expectedHarvestDate)} <span className="text-gray">({daysToHarvest(p)} d)</span>
        </span>
      ),
      sortValue: (p) => p.crop!.expectedHarvestDate
    },
    { key: 'water', header: 'Water Req.', align: 'right', render: (p) => <span className="mono">{fmtInt(p.crop!.waterRequirementMm)} mm</span>, sortValue: (p) => p.crop!.waterRequirementMm },
    {
      key: 'temp',
      header: 'Preferred Temp',
      align: 'right',
      render: (p) => (
        <span className="mono">
          {p.crop!.tempMin}–{p.crop!.tempMax}°C
        </span>
      )
    },
    {
      key: 'moist',
      header: 'Preferred Moisture',
      align: 'right',
      render: (p) => (
        <span className="mono">
          {p.crop!.moistureMin}–{p.crop!.moistureMax}%
        </span>
      )
    },
    { key: 'health', header: 'Health', render: (p) => <Badge style={healthBadge(p.state.cropHealth)} />, sortValue: (p) => p.state.stressIndex },
    { key: 'yield', header: 'Est. Yield', align: 'right', render: (p) => <span className="mono">{fmtInt(p.crop!.estimatedYieldKg)} kg</span>, sortValue: (p) => p.crop!.estimatedYieldKg }
  ];

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Crops" subtitle="Crop profile, growth stage and model-based health evaluation for every planted plot." />
      <Panel title={`Planted crops (${rows.length})`} noPad>
        <DataTable
          label="Crops"
          columns={columns}
          rows={rows}
          rowKey={(p) => p.id}
          selectedKey={selectedId}
          onSelect={(p) => setSelectedId(p.id)}
          searchText={(p) => `${p.name} ${CROP_LABEL[p.crop!.cropType]} ${p.crop!.growthStage}`}
          searchPlaceholder="Search plot or crop…"
          pageSize={settings.rowsPerPage}
          initialSort={{ key: 'plot', dir: 'asc' }}
        />
      </Panel>
      {settings.showDisclaimer && <p className="m-0 text-[11.5px] text-gray">{MODEL_DISCLAIMER}</p>}

      <Drawer open={selected !== null} onClose={() => setSelectedId(null)} title={selected ? `${selected.name} — ${CROP_LABEL[selected.crop!.cropType]}` : 'Crop'}>
        {selected && selected.crop && (
          <div className="flex flex-col gap-4">
            <dl className="kv">
              <dt>Health</dt>
              <dd>
                <Badge style={healthBadge(selected.state.cropHealth)} /> <Badge style={riskBadge(selected.state.riskLevel)} />
              </dd>
              <dt>Stress index</dt>
              <dd className="mono">{fmt(selected.state.stressIndex, 0)} / 100</dd>
              <dt>Growth stage</dt>
              <dd>{humanize(selected.crop.growthStage)}</dd>
              <dt>Days to harvest</dt>
              <dd className="mono">{daysToHarvest(selected)}</dd>
              <dt>Soil moisture</dt>
              <dd>
                <span className="mono font-semibold">{fmt(selected.state.soilMoisture)}%</span>
                <span className="ml-1 text-gray">(preferred {selected.crop.moistureMin}–{selected.crop.moistureMax}%)</span>
                <div className="mt-1">
                  <ProgressBar value={selected.state.soilMoisture} min={selected.crop.moistureMin} max={selected.crop.moistureMax} />
                </div>
              </dd>
              <dt>Air temperature</dt>
              <dd className="mono">
                {fmt(selected.state.airTemperature)}°C <span className="text-gray">(preferred {selected.crop.tempMin}–{selected.crop.tempMax})</span>
              </dd>
              <dt>Estimated yield</dt>
              <dd className="mono">{fmtInt(selected.crop.estimatedYieldKg)} kg</dd>
            </dl>
            <section>
              <h3 className="label">Why this evaluation (explainable rules)</h3>
              {selected.findings.length === 0 ? (
                <p className="m-0 text-[12.5px] text-gray">No water, heat or moisture stress detected. Conditions are within the crop&apos;s preferred ranges.</p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {selected.findings.map((f) => (
                    <li key={f.kind} className="border border-line-soft p-2">
                      <Badge style={riskBadge(f.level)} /> <strong>{humanize(f.kind)}</strong>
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
            <p className="m-0 text-[11.5px] text-gray">{MODEL_DISCLAIMER}</p>
          </div>
        )}
      </Drawer>
    </div>
  );
}
