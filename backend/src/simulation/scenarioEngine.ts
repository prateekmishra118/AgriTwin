import { clamp, riskIndex, round } from '../digitalTwin/types';
import type { CropProfile, IrrigationModeValue, PlotState, RiskLevelValue } from '../digitalTwin/types';
import { evaluateCropCondition } from '../prediction/riskEngine';
import { estimateYieldKg } from '../prediction/yieldModel';
import { IRRIGATION_FLOW_L_PER_MIN, stepPlotState } from '../simulator/physics';

export const REFERENCE_IRRIGATION_MIN_PER_DAY = 90;
const STEP_MINUTES = 15;

export interface ScenarioParams {
  temperatureChange: number;
  rainfallChange: number;
  irrigationLevel: number;
  soilMoistureOverride: number | null;
  humidityChange: number;
}

export interface ScenarioContext {
  state: PlotState;
  profile: CropProfile;
  areaHa: number;
  defaultIrrigationLevel: number;
  expectedRainfallMm: number;
  horizonHours: number;
}

export interface ScenarioMetric {
  metric: string;
  unit: string;
  current: number;
  baseline: number;
  simulated: number;
  changePercent: number;
  currentLabel: string | null;
  simulatedLabel: string | null;
}

export interface ScenarioOutcome {
  metrics: ScenarioMetric[];
  impactReasons: string[];
  recommendedAction: string;
  recommendedIrrigationLevel: number | null;
  baselineEndState: PlotState;
  simulatedEndState: PlotState;
}

export function defaultIrrigationLevel(mode: IrrigationModeValue): number {
  if (mode === 'AUTO') return 50;
  if (mode === 'MANUAL') return 20;
  return 0;
}

export function irrigationLevelToThreshold(level: number, profile: CropProfile): number {
  const width = profile.moistureMax - profile.moistureMin;
  return round(clamp(profile.moistureMin + (level / 100) * width * 0.8, profile.moistureMin - 5, profile.moistureMax - 5), 1);
}

interface ProjectionInput {
  temperatureDelta: number;
  humidityDelta: number;
  rainfallMm: number;
  irrigationLevel: number;
  startMoisture: number;
}

interface Projection {
  endState: PlotState;
  peakStress: number;
  meanStress: number;
  peakRisk: RiskLevelValue;
  waterUsedL: number;
}

function project(ctx: ScenarioContext, input: ProjectionInput): Projection {
  const steps = Math.max(1, Math.round((ctx.horizonHours * 60) / STEP_MINUTES));
  const env = {
    temperature: ctx.state.airTemperature + input.temperatureDelta,
    humidity: clamp(ctx.state.humidity + input.humidityDelta, 5, 100),
    rainRateMmPerHour: Math.max(0, input.rainfallMm) / ctx.horizonHours,
    windSpeedKmh: 8,
    lightIntensity: ctx.state.lightIntensity
  };
  const irrigationMinutesPerStep =
    ((REFERENCE_IRRIGATION_MIN_PER_DAY * clamp(input.irrigationLevel, 0, 100)) / 100 / 24) * (STEP_MINUTES / 60);

  let state: PlotState = { ...ctx.state, soilMoisture: clamp(input.startMoisture, 0, 100) };
  let peakStress = 0;
  let stressSum = 0;
  let peakRisk: RiskLevelValue = 'LOW';
  let waterUsedL = 0;

  for (let i = 0; i < steps; i++) {
    const result = stepPlotState(state, env, { dtMinutes: STEP_MINUTES, irrigationMinutes: irrigationMinutesPerStep });
    state = result.state;
    waterUsedL += result.waterUsedL;
    const condition = evaluateCropCondition(state, ctx.profile);
    peakStress = Math.max(peakStress, condition.stressIndex);
    stressSum += condition.stressIndex;
    if (riskIndex(condition.riskLevel) > riskIndex(peakRisk)) peakRisk = condition.riskLevel;
  }

  return { endState: state, peakStress, meanStress: stressSum / steps, peakRisk, waterUsedL };
}

function percentChange(current: number, simulated: number): number {
  if (current === 0) return simulated === 0 ? 0 : 100 * Math.sign(simulated);
  return round(((simulated - current) / Math.abs(current)) * 100, 1);
}

function signed(value: number, decimals = 1): string {
  const r = round(value, decimals);
  return `${r > 0 ? '+' : ''}${r}`;
}

function acceptable(p: Projection, profile: CropProfile): boolean {
  return (
    p.endState.soilMoisture >= profile.moistureMin &&
    p.endState.soilMoisture <= profile.moistureMax &&
    p.peakStress <= 35
  );
}

export function runScenario(ctx: ScenarioContext, params: ScenarioParams): ScenarioOutcome {
  const startMoistureScenario = params.soilMoistureOverride ?? ctx.state.soilMoisture;

  const baselineInput: ProjectionInput = {
    temperatureDelta: 0,
    humidityDelta: 0,
    rainfallMm: ctx.expectedRainfallMm,
    irrigationLevel: ctx.defaultIrrigationLevel,
    startMoisture: ctx.state.soilMoisture
  };
  const scenarioInput: ProjectionInput = {
    temperatureDelta: params.temperatureChange,
    humidityDelta: params.humidityChange,
    rainfallMm: Math.max(0, ctx.expectedRainfallMm + params.rainfallChange),
    irrigationLevel: params.irrigationLevel,
    startMoisture: startMoistureScenario
  };

  const baseline = project(ctx, baselineInput);
  const simulated = project(ctx, scenarioInput);
  const nowCondition = evaluateCropCondition(ctx.state, ctx.profile);

  const healthScore = (meanStress: number) => round(100 - meanStress * 0.85, 1);
  const currentYield = estimateYieldKg(ctx.profile.cropType, ctx.areaHa, nowCondition.stressIndex);
  const baselineYield = estimateYieldKg(ctx.profile.cropType, ctx.areaHa, baseline.meanStress);
  const simulatedYield = estimateYieldKg(ctx.profile.cropType, ctx.areaHa, simulated.meanStress);

  const riskNumber = (level: RiskLevelValue) => riskIndex(level);
  const currentRiskNumber = riskNumber(nowCondition.riskLevel);

  const metrics: ScenarioMetric[] = [
    {
      metric: 'Soil Moisture',
      unit: '%',
      current: round(ctx.state.soilMoisture),
      baseline: round(baseline.endState.soilMoisture),
      simulated: round(simulated.endState.soilMoisture),
      changePercent: percentChange(ctx.state.soilMoisture, simulated.endState.soilMoisture),
      currentLabel: null,
      simulatedLabel: null
    },
    {
      metric: 'Water Usage',
      unit: 'L',
      current: round(baseline.waterUsedL, 0),
      baseline: round(baseline.waterUsedL, 0),
      simulated: round(simulated.waterUsedL, 0),
      changePercent: percentChange(baseline.waterUsedL, simulated.waterUsedL),
      currentLabel: null,
      simulatedLabel: null
    },
    {
      metric: 'Crop Stress',
      unit: 'index',
      current: round(nowCondition.stressIndex),
      baseline: round(baseline.peakStress),
      simulated: round(simulated.peakStress),
      changePercent: percentChange(nowCondition.stressIndex, simulated.peakStress),
      currentLabel: null,
      simulatedLabel: null
    },
    {
      metric: 'Crop Health',
      unit: 'score',
      current: healthScore(nowCondition.stressIndex),
      baseline: healthScore(baseline.meanStress),
      simulated: healthScore(simulated.meanStress),
      changePercent: percentChange(healthScore(nowCondition.stressIndex), healthScore(simulated.meanStress)),
      currentLabel: null,
      simulatedLabel: null
    },
    {
      metric: 'Risk',
      unit: 'level',
      current: currentRiskNumber,
      baseline: riskNumber(baseline.peakRisk),
      simulated: riskNumber(simulated.peakRisk),
      changePercent: percentChange(currentRiskNumber, riskNumber(simulated.peakRisk)),
      currentLabel: nowCondition.riskLevel,
      simulatedLabel: simulated.peakRisk
    },
    {
      metric: 'Estimated Yield',
      unit: 'kg',
      current: currentYield,
      baseline: baselineYield,
      simulated: simulatedYield,
      changePercent: percentChange(currentYield, simulatedYield),
      currentLabel: null,
      simulatedLabel: null
    }
  ];

  const reasons: string[] = [];
  const hours = ctx.horizonHours;
  const moistureDeltaFor = (partial: Partial<ProjectionInput>) =>
    project(ctx, { ...baselineInput, ...partial }).endState.soilMoisture - baseline.endState.soilMoisture;

  if (params.temperatureChange !== 0) {
    const delta = moistureDeltaFor({ temperatureDelta: params.temperatureChange });
    reasons.push(
      `A temperature change of ${signed(params.temperatureChange)}°C ${params.temperatureChange > 0 ? 'increases' : 'decreases'} evapotranspiration and water demand, shifting projected soil moisture by ${signed(delta)} points over ${hours} h.`
    );
  }
  if (params.rainfallChange !== 0) {
    const delta = moistureDeltaFor({ rainfallMm: Math.max(0, ctx.expectedRainfallMm + params.rainfallChange) });
    reasons.push(
      `${params.rainfallChange < 0 ? 'Reduced' : 'Increased'} rainfall (${signed(params.rainfallChange)} mm) ${params.rainfallChange < 0 ? 'lowers' : 'raises'} soil moisture by about ${signed(delta)} points and ${params.rainfallChange < 0 ? 'increases' : 'decreases'} the irrigation requirement.`
    );
  }
  if (params.humidityChange !== 0) {
    const delta = moistureDeltaFor({ humidityDelta: params.humidityChange });
    reasons.push(
      `A humidity change of ${signed(params.humidityChange)} points ${params.humidityChange < 0 ? 'increases' : 'decreases'} evaporation demand, changing projected soil moisture by ${signed(delta)} points.`
    );
  }
  if (params.irrigationLevel !== ctx.defaultIrrigationLevel) {
    const waterDelta = simulated.waterUsedL - baseline.waterUsedL;
    const more = params.irrigationLevel > ctx.defaultIrrigationLevel;
    let text = `${more ? 'Increasing' : 'Reducing'} irrigation (${ctx.defaultIrrigationLevel}% → ${params.irrigationLevel}%) ${more ? 'adds' : 'removes'} about ${round(Math.abs(waterDelta), 0)} L of water over ${hours} h.`;
    if (!more && simulated.peakStress > baseline.peakStress + 1) {
      text += ' This decreases water consumption but increases water-stress risk.';
    }
    if (more && simulated.endState.soilMoisture > ctx.profile.moistureMax) {
      text += ' This pushes soil moisture above the preferred maximum.';
    }
    reasons.push(text);
  }
  if (params.soilMoistureOverride !== null) {
    reasons.push(
      `The scenario starts from a soil moisture of ${round(params.soilMoistureOverride)}% instead of the current ${round(ctx.state.soilMoisture)}%.`
    );
  }
  if (reasons.length === 0) {
    reasons.push('No scenario parameter differs from current conditions, so the projection equals the baseline trajectory.');
  }

  const end = simulated.endState.soilMoisture;
  if (end < ctx.profile.moistureMin) {
    reasons.push(
      `Projected soil moisture (${round(end)}%) falls below the preferred range (${ctx.profile.moistureMin}–${ctx.profile.moistureMax}%), indicating water-stress risk.`
    );
  } else if (end > ctx.profile.moistureMax) {
    reasons.push(
      `Projected soil moisture (${round(end)}%) exceeds the preferred range (${ctx.profile.moistureMin}–${ctx.profile.moistureMax}%), indicating excess-moisture risk.`
    );
  } else {
    reasons.push(`Projected soil moisture (${round(end)}%) stays within the preferred range.`);
  }
  if (riskIndex(simulated.peakRisk) > riskIndex(baseline.peakRisk)) {
    reasons.push(`Peak risk rises from ${baseline.peakRisk} to ${simulated.peakRisk} compared with the baseline trajectory.`);
  } else if (riskIndex(simulated.peakRisk) < riskIndex(baseline.peakRisk)) {
    reasons.push(`Peak risk drops from ${baseline.peakRisk} to ${simulated.peakRisk} compared with the baseline trajectory.`);
  }

  let recommendedLevel: number | null = null;
  let bestLevel = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestMoistureOk = false;
  for (let level = 0; level <= 100; level += 5) {
    const candidate = project(ctx, { ...scenarioInput, irrigationLevel: level });
    if (acceptable(candidate, ctx.profile)) {
      recommendedLevel = level;
      break;
    }
    const moisture = candidate.endState.soilMoisture;
    const moistureOk = moisture >= ctx.profile.moistureMin && moisture <= ctx.profile.moistureMax;
    const distance = moistureOk ? 0 : Math.min(Math.abs(moisture - ctx.profile.moistureMin), Math.abs(moisture - ctx.profile.moistureMax));
    const score = (moistureOk ? 0 : 1000 + distance) + candidate.peakStress;
    if (score < bestScore) {
      bestScore = score;
      bestLevel = level;
      bestMoistureOk = moistureOk;
    }
  }
  const fullyResolved = recommendedLevel !== null;
  if (recommendedLevel === null) recommendedLevel = bestLevel;

  const litersFor = (level: number) =>
    round((REFERENCE_IRRIGATION_MIN_PER_DAY * level * IRRIGATION_FLOW_L_PER_MIN * hours) / 100 / 24, 0);

  let recommendedAction: string;
  if (fullyResolved) {
    if (acceptable(simulated, ctx.profile) && params.irrigationLevel <= recommendedLevel + 10) {
      recommendedAction = `The selected irrigation level (${params.irrigationLevel}%) keeps soil moisture within the preferred range and projected stress low. No change is needed.`;
    } else if (recommendedLevel > params.irrigationLevel) {
      recommendedAction = `Increase irrigation to ${recommendedLevel}% (about ${litersFor(recommendedLevel)} L over ${hours} h) to keep soil moisture within the preferred range and reduce projected water stress.`;
    } else {
      recommendedAction = `Irrigation of ${params.irrigationLevel}% over-waters under this scenario. ${recommendedLevel}% is sufficient and saves about ${round(litersFor(params.irrigationLevel) - litersFor(recommendedLevel), 0)} L.`;
    }
  } else if (bestMoistureOk) {
    recommendedAction =
      recommendedLevel > params.irrigationLevel
        ? `Increase irrigation to ${recommendedLevel}% (about ${litersFor(recommendedLevel)} L over ${hours} h) to keep soil moisture within the preferred range. Projected crop stress will stay elevated because of temperature, which irrigation alone cannot offset; consider shading or cooling measures.`
        : `Irrigation of ${params.irrigationLevel}% is already the best available setting. Projected crop stress stays elevated because of temperature, which irrigation alone cannot offset; consider shading or cooling measures.`;
  } else {
    recommendedAction =
      'Even at maximum irrigation this scenario cannot keep soil moisture within the preferred range. Review the scenario assumptions or add water sources.';
  }

  return {
    metrics,
    impactReasons: reasons,
    recommendedAction,
    recommendedIrrigationLevel: recommendedLevel,
    baselineEndState: baseline.endState,
    simulatedEndState: simulated.endState
  };
}
