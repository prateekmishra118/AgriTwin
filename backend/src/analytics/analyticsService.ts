import { prisma } from '../database/prisma';
import { twinEngine } from '../digitalTwin/engineInstance';
import { computeStressIndex } from '../prediction/riskEngine';
import { round } from '../digitalTwin/types';
import type { CropKind, CropProfile, PlotState } from '../digitalTwin/types';
import type { AnalyticsQuery } from '../validators/analytics.validators';
import type { RangeValue } from '../validators/common';
import { MODEL_DISCLAIMER, windowFor } from '../services/engineAccess';

const BUCKET_MS: Record<RangeValue, number> = {
  '1h': 5 * 60 * 1000,
  '6h': 15 * 60 * 1000,
  '24h': 60 * 60 * 1000,
  '7d': 6 * 60 * 60 * 1000
};

interface BucketCell {
  moistureSum: number;
  moistureN: number;
  tempSum: number;
  tempN: number;
}

type SeriesRow = { timestamp: string } & Record<string, number | string>;

const BASE_STATE: PlotState = {
  soilMoisture: 50,
  soilTemperature: 25,
  soilPh: 6.5,
  airTemperature: 27,
  humidity: 60,
  rainRate: 0,
  recentRainfallMm: 5,
  lightIntensity: 50
};

function rowsFromMap(map: Map<number, Record<string, number>>): SeriesRow[] {
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([bucket, values]) => ({ timestamp: new Date(bucket).toISOString(), ...values }));
}

export async function getAnalytics(query: AnalyticsQuery) {
  const { start, end } = windowFor(query.range);
  const bucketMs = BUCKET_MS[query.range];

  const plots = await prisma.plot.findMany({
    where: {
      ...(query.plotId ? { id: query.plotId } : {}),
      ...(query.crop ? { crops: { some: { cropType: query.crop, isActive: true } } } : {})
    },
    orderBy: [{ rowIndex: 'asc' }, { colIndex: 'asc' }],
    include: {
      crops: { where: { isActive: true }, take: 1 },
      sensors: { where: { type: { in: ['SOIL_MOISTURE', 'AIR_TEMPERATURE'] } }, select: { id: true, type: true } }
    }
  });

  const meta = {
    range: query.range,
    start: start.toISOString(),
    end: end.toISOString(),
    bucketMinutes: bucketMs / 60000,
    plots: plots.map((p) => ({ id: p.id, code: p.code, name: p.name, cropType: p.crops[0]?.cropType ?? null })),
    disclaimer: MODEL_DISCLAIMER
  };

  if (plots.length === 0) {
    return {
      meta,
      soilMoistureTrend: [],
      temperatureTrend: [],
      cropHealthTrend: [],
      rainfall: [],
      waterConsumption: [],
      irrigationHistory: [],
      plotComparison: [],
      resourceEfficiency: []
    };
  }

  const sensorMap = new Map<string, { plotCode: string; type: string }>();
  for (const p of plots) for (const s of p.sensors) sensorMap.set(s.id, { plotCode: p.code, type: s.type });

  const readings = await prisma.sensorReading.findMany({
    where: { sensorId: { in: [...sensorMap.keys()] }, timestamp: { gte: start, lte: end } },
    orderBy: { timestamp: 'asc' },
    take: 40000,
    select: { sensorId: true, value: true, timestamp: true }
  });

  const buckets = new Map<number, Map<string, BucketCell>>();
  for (const r of readings) {
    const info = sensorMap.get(r.sensorId);
    if (!info) continue;
    const key = Math.floor(r.timestamp.getTime() / bucketMs) * bucketMs;
    let perPlot = buckets.get(key);
    if (!perPlot) {
      perPlot = new Map();
      buckets.set(key, perPlot);
    }
    let cell = perPlot.get(info.plotCode);
    if (!cell) {
      cell = { moistureSum: 0, moistureN: 0, tempSum: 0, tempN: 0 };
      perPlot.set(info.plotCode, cell);
    }
    if (info.type === 'SOIL_MOISTURE') {
      cell.moistureSum += r.value;
      cell.moistureN += 1;
    } else {
      cell.tempSum += r.value;
      cell.tempN += 1;
    }
  }

  const profiles = new Map<string, CropProfile>();
  for (const p of plots) {
    const crop = p.crops[0];
    if (crop) {
      profiles.set(p.code, {
        cropType: crop.cropType as CropKind,
        tempMin: crop.preferredTempMinC,
        tempMax: crop.preferredTempMaxC,
        moistureMin: crop.preferredMoistureMin,
        moistureMax: crop.preferredMoistureMax,
        waterRequirementMm: crop.waterRequirementMm
      });
    }
  }

  const moistureRows = new Map<number, Record<string, number>>();
  const tempRows = new Map<number, Record<string, number>>();
  const healthRows = new Map<number, Record<string, number>>();
  const healthTotals = new Map<string, { sum: number; n: number }>();
  const moistureTotals = new Map<string, { sum: number; n: number }>();
  const tempTotals = new Map<string, { sum: number; n: number }>();

  for (const [bucket, perPlot] of buckets.entries()) {
    for (const [code, cell] of perPlot.entries()) {
      const moisture = cell.moistureN ? cell.moistureSum / cell.moistureN : null;
      const temp = cell.tempN ? cell.tempSum / cell.tempN : null;
      if (moisture !== null) {
        moistureRows.set(bucket, { ...(moistureRows.get(bucket) ?? {}), [code]: round(moisture, 1) });
        const t = moistureTotals.get(code) ?? { sum: 0, n: 0 };
        moistureTotals.set(code, { sum: t.sum + moisture, n: t.n + 1 });
      }
      if (temp !== null) {
        tempRows.set(bucket, { ...(tempRows.get(bucket) ?? {}), [code]: round(temp, 1) });
        const t = tempTotals.get(code) ?? { sum: 0, n: 0 };
        tempTotals.set(code, { sum: t.sum + temp, n: t.n + 1 });
      }
      const profile = profiles.get(code);
      if (moisture !== null && temp !== null && profile) {
        const stress = computeStressIndex({ ...BASE_STATE, soilMoisture: moisture, airTemperature: temp }, profile);
        const health = round(100 - stress, 1);
        healthRows.set(bucket, { ...(healthRows.get(bucket) ?? {}), [code]: health });
        const t = healthTotals.get(code) ?? { sum: 0, n: 0 };
        healthTotals.set(code, { sum: t.sum + health, n: t.n + 1 });
      }
    }
  }

  const farm = await prisma.farm.findFirst({ orderBy: { createdAt: 'asc' }, select: { id: true } });
  const weather = farm
    ? await prisma.weatherReading.findMany({
        where: { farmId: farm.id, timestamp: { gte: start, lte: end } },
        orderBy: { timestamp: 'asc' },
        take: 5000,
        select: { rainfall: true, timestamp: true }
      })
    : [];
  const rainBuckets = new Map<number, { sum: number; n: number }>();
  for (const w of weather) {
    const key = Math.floor(w.timestamp.getTime() / bucketMs) * bucketMs;
    const cell = rainBuckets.get(key) ?? { sum: 0, n: 0 };
    rainBuckets.set(key, { sum: cell.sum + w.rainfall, n: cell.n + 1 });
  }
  const rainfall = [...rainBuckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([bucket, cell]) => ({
      timestamp: new Date(bucket).toISOString(),
      rainfallMm: round((cell.sum / cell.n) * (bucketMs / 3600000), 2)
    }));

  const events = await prisma.irrigationEvent.findMany({
    where: { startedAt: { gte: start, lte: end }, zone: { plotId: { in: plots.map((p) => p.id) } } },
    orderBy: { startedAt: 'asc' },
    include: { zone: { select: { plot: { select: { code: true } } } } }
  });

  const waterRows = new Map<number, Record<string, number>>();
  const waterTotals = new Map<string, number>();
  for (const e of events) {
    const code = e.zone.plot.code;
    const key = Math.floor(e.startedAt.getTime() / bucketMs) * bucketMs;
    const row = waterRows.get(key) ?? {};
    row[code] = round((row[code] ?? 0) + e.waterUsedL, 1);
    waterRows.set(key, row);
    waterTotals.set(code, (waterTotals.get(code) ?? 0) + e.waterUsedL);
  }

  const irrigationHistory = events
    .slice(-30)
    .reverse()
    .map((e) => ({
      id: e.id,
      plotCode: e.zone.plot.code,
      triggeredBy: e.triggeredBy,
      startedAt: e.startedAt,
      endedAt: e.endedAt,
      durationMinutes: e.durationMinutes,
      waterUsedL: e.waterUsedL
    }));

  const avg = (m: Map<string, { sum: number; n: number }>, code: string): number | null => {
    const t = m.get(code);
    return t && t.n > 0 ? round(t.sum / t.n, 1) : null;
  };

  const engineReady = twinEngine.isReady();
  const plotComparison = plots.map((p) => {
    let currentStress: number | null = null;
    if (engineReady) {
      try {
        currentStress = twinEngine.getPlot(p.id).state.stressIndex;
      } catch {
        currentStress = null;
      }
    }
    return {
      plotCode: p.code,
      plotName: p.name,
      cropType: p.crops[0]?.cropType ?? null,
      avgSoilMoisture: avg(moistureTotals, p.code),
      avgAirTemperature: avg(tempTotals, p.code),
      avgHealthScore: avg(healthTotals, p.code),
      waterUsedL: round(waterTotals.get(p.code) ?? 0, 0),
      currentStress
    };
  });

  const resourceEfficiency = plots.map((p) => {
    const water = waterTotals.get(p.code) ?? 0;
    const health = avg(healthTotals, p.code);
    return {
      plotCode: p.code,
      waterUsedL: round(water, 0),
      litersPerHa: round(water / p.areaHa, 0),
      avgHealthScore: health,
      healthPerKiloLiter: water > 0 && health !== null ? round(health / (water / 1000), 1) : null
    };
  });

  return {
    meta,
    soilMoistureTrend: rowsFromMap(moistureRows),
    temperatureTrend: rowsFromMap(tempRows),
    cropHealthTrend: rowsFromMap(healthRows),
    rainfall,
    waterConsumption: rowsFromMap(waterRows),
    irrigationHistory,
    plotComparison,
    resourceEfficiency
  };
}
