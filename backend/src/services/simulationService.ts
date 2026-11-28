import { prisma } from '../database/prisma';
import { twinEngine } from '../digitalTwin/engineInstance';
import { ApiError } from '../middleware/errorHandler';
import { defaultIrrigationLevel, runScenario } from '../simulation/scenarioEngine';
import type { SimulationCreateInput } from '../validators/simulation.validators';
import { currentSimTime, guard, MODEL_DISCLAIMER } from './engineAccess';

interface SimulationRow {
  id: string;
  plotId: string;
  name: string;
  status: string;
  temperatureChange: number;
  rainfallChange: number;
  irrigationLevel: number;
  soilMoistureOverride: number | null;
  humidityChange: number;
  horizonHours: number;
  impactReasons: string[];
  recommendedAction: string | null;
  createdAt: Date;
  ranAt: Date | null;
  appliedAt: Date | null;
  plot?: { code: string; name: string };
  results?: Array<{
    metric: string;
    unit: string | null;
    currentValue: number;
    baselineValue: number;
    simulatedValue: number;
    changePercent: number;
    currentLabel: string | null;
    simulatedLabel: string | null;
  }>;
}

function format(sim: SimulationRow) {
  return {
    id: sim.id,
    plotId: sim.plotId,
    plotCode: sim.plot?.code ?? null,
    plotName: sim.plot?.name ?? null,
    name: sim.name,
    status: sim.status,
    parameters: {
      temperatureChange: sim.temperatureChange,
      rainfallChange: sim.rainfallChange,
      irrigationLevel: sim.irrigationLevel,
      soilMoistureOverride: sim.soilMoistureOverride,
      humidityChange: sim.humidityChange
    },
    horizonHours: sim.horizonHours,
    impactReasons: sim.impactReasons,
    recommendedAction: sim.recommendedAction,
    createdAt: sim.createdAt,
    ranAt: sim.ranAt,
    appliedAt: sim.appliedAt,
    metrics: (sim.results ?? []).map((r) => ({
      metric: r.metric,
      unit: r.unit,
      current: r.currentValue,
      baseline: r.baselineValue,
      simulated: r.simulatedValue,
      changePercent: r.changePercent,
      currentLabel: r.currentLabel,
      simulatedLabel: r.simulatedLabel
    })),
    disclaimer: MODEL_DISCLAIMER
  };
}

async function expectedRainfallMm(): Promise<number> {
  const end = currentSimTime();
  const rows = await prisma.weatherReading.findMany({
    where: { timestamp: { gte: new Date(end.getTime() - 24 * 3600000), lte: end } },
    select: { rainfall: true }
  });
  if (rows.length === 0) return 0;
  const mean = rows.reduce((sum, r) => sum + r.rainfall, 0) / rows.length;
  return Math.round(mean * 24 * 10) / 10;
}

const include = {
  plot: { select: { code: true, name: true } },
  results: { orderBy: { createdAt: 'asc' as const } }
};

export async function getSimulationContext(plotId: string) {
  const model = await guard(() => twinEngine.getPlotModel(plotId));
  const rain = await expectedRainfallMm();
  return {
    plot: { id: model.id, code: model.code, name: model.name, areaHa: model.areaHa, cropType: model.profile.cropType },
    current: model.state,
    preferred: {
      moistureMin: model.profile.moistureMin,
      moistureMax: model.profile.moistureMax,
      tempMin: model.profile.tempMin,
      tempMax: model.profile.tempMax
    },
    irrigationMode: model.mode,
    defaultIrrigationLevel: defaultIrrigationLevel(model.mode),
    expectedRainfallMm: rain
  };
}

export async function createSimulation(input: SimulationCreateInput) {
  await guard(() => twinEngine.getPlotModel(input.plotId));
  const userId =
    twinEngine.getActingUserId() ?? (await prisma.user.findFirst({ orderBy: { createdAt: 'asc' }, select: { id: true } }))?.id;
  if (!userId) throw new ApiError(409, 'No operator user exists. Run the database seed script first.');

  const sim = await prisma.simulation.create({
    data: {
      plotId: input.plotId,
      createdById: userId,
      name: input.name,
      temperatureChange: input.temperatureChange,
      rainfallChange: input.rainfallChange,
      irrigationLevel: input.irrigationLevel,
      soilMoistureOverride: input.soilMoistureOverride ?? null,
      humidityChange: input.humidityChange,
      horizonHours: input.horizonHours
    },
    include
  });
  return format(sim);
}

export async function getSimulation(id: string) {
  const sim = await prisma.simulation.findUnique({ where: { id }, include });
  if (!sim) throw new ApiError(404, 'Simulation not found.');
  return format(sim);
}

export async function listSimulations(plotId?: string) {
  const sims = await prisma.simulation.findMany({
    where: plotId ? { plotId } : {},
    orderBy: { createdAt: 'desc' },
    take: 20,
    include
  });
  return sims.map(format);
}

export async function runSimulation(id: string) {
  const sim = await prisma.simulation.findUnique({ where: { id } });
  if (!sim) throw new ApiError(404, 'Simulation not found.');
  if (sim.status === 'APPLIED') {
    throw new ApiError(409, 'This scenario was already applied. Create a new scenario to run another simulation.');
  }

  const model = await guard(() => twinEngine.getPlotModel(sim.plotId));
  const rain = await expectedRainfallMm();

  const outcome = runScenario(
    {
      state: model.state,
      profile: model.profile,
      areaHa: model.areaHa,
      defaultIrrigationLevel: defaultIrrigationLevel(model.mode),
      expectedRainfallMm: rain,
      horizonHours: sim.horizonHours
    },
    {
      temperatureChange: sim.temperatureChange,
      rainfallChange: sim.rainfallChange,
      irrigationLevel: sim.irrigationLevel,
      soilMoistureOverride: sim.soilMoistureOverride,
      humidityChange: sim.humidityChange
    }
  );

  await prisma.$transaction([
    prisma.simulationResult.deleteMany({ where: { simulationId: id } }),
    prisma.simulationResult.createMany({
      data: outcome.metrics.map((m) => ({
        simulationId: id,
        metric: m.metric,
        unit: m.unit,
        currentValue: m.current,
        baselineValue: m.baseline,
        simulatedValue: m.simulated,
        changePercent: m.changePercent,
        currentLabel: m.currentLabel,
        simulatedLabel: m.simulatedLabel
      }))
    }),
    prisma.simulation.update({
      where: { id },
      data: {
        status: 'RUN',
        ranAt: new Date(),
        impactReasons: outcome.impactReasons,
        recommendedAction: outcome.recommendedAction
      }
    })
  ]);

  return getSimulation(id);
}

export async function applySimulation(id: string) {
  const sim = await prisma.simulation.findUnique({ where: { id } });
  if (!sim) throw new ApiError(404, 'Simulation not found.');
  if (sim.status === 'APPLIED') throw new ApiError(409, 'This scenario was already applied.');
  if (sim.status !== 'RUN') throw new ApiError(409, 'Run the simulation before applying it to the digital twin.');

  await guard(() =>
    twinEngine.applyScenario(sim.plotId, {
      temperatureChange: sim.temperatureChange,
      rainfallChange: sim.rainfallChange,
      irrigationLevel: sim.irrigationLevel,
      soilMoistureOverride: sim.soilMoistureOverride,
      humidityChange: sim.humidityChange
    })
  );

  await prisma.simulation.update({ where: { id }, data: { status: 'APPLIED', appliedAt: new Date() } });
  return getSimulation(id);
}
