import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { evaluatePlotAlerts } from '../src/digitalTwin/alertRules';
import { CROP_DEFAULTS, PLOT_SENSOR_TYPES, UTILITY_SENSOR_TYPES, profileFor, sensorDefinition } from '../src/digitalTwin/cropProfiles';
import { PHYSICAL_LIMITS, readingStatus } from '../src/digitalTwin/readingStatus';
import { clamp, round } from '../src/digitalTwin/types';
import type { CropKind, IrrigationModeValue, PlotState, SensorKind } from '../src/digitalTwin/types';
import { evaluateCropCondition } from '../src/prediction/riskEngine';
import { estimateYieldKg } from '../src/prediction/yieldModel';

const prisma = new PrismaClient();

type Scenario = 'healthy' | 'warning' | 'critical';

interface PlotSeed {
  code: string;
  crop: CropKind;
  row: number;
  col: number;
  soil: string;
  areaHa: number;
  scenario: Scenario;
  mode: IrrigationModeValue;
  stage: 'SEEDLING' | 'VEGETATIVE' | 'FLOWERING' | 'FRUITING' | 'MATURE';
  ageDays: number;
}

const PLOTS: PlotSeed[] = [
  { code: 'A', crop: 'RICE', row: 0, col: 0, soil: 'Clay loam', areaHa: 7.5, scenario: 'healthy', mode: 'AUTO', stage: 'VEGETATIVE', ageDays: 48 },
  { code: 'B', crop: 'TOMATO', row: 0, col: 1, soil: 'Sandy loam', areaHa: 5.2, scenario: 'warning', mode: 'MANUAL', stage: 'FLOWERING', ageDays: 52 },
  { code: 'C', crop: 'COTTON', row: 0, col: 2, soil: 'Black soil', areaHa: 8.4, scenario: 'healthy', mode: 'AUTO', stage: 'VEGETATIVE', ageDays: 61 },
  { code: 'D', crop: 'MAIZE', row: 1, col: 0, soil: 'Alluvial', areaHa: 6.8, scenario: 'healthy', mode: 'AUTO', stage: 'FLOWERING', ageDays: 57 },
  { code: 'E', crop: 'RICE', row: 1, col: 1, soil: 'Clay loam', areaHa: 7.1, scenario: 'healthy', mode: 'AUTO', stage: 'VEGETATIVE', ageDays: 44 },
  { code: 'F', crop: 'TOMATO', row: 1, col: 2, soil: 'Sandy loam', areaHa: 5.0, scenario: 'critical', mode: 'MANUAL', stage: 'FRUITING', ageDays: 71 }
];

const STEP_MIN = 15;
const POINTS = 97;
const RAIN_HOURS_AGO = [9, 10];

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function localHour(date: Date): number {
  return (date.getUTCHours() + date.getUTCMinutes() / 60 + 5.5 + 24) % 24;
}

function tempShape(date: Date): number {
  return 6 * Math.sin((2 * Math.PI * (localHour(date) - 9)) / 24);
}

function lightShape(date: Date): number {
  const h = localHour(date);
  return h < 6 || h > 18 ? 0 : 95 * Math.sin((Math.PI * (h - 6)) / 12);
}

function initialState(crop: CropKind, scenario: Scenario): PlotState {
  const profile = profileFor(crop);
  const width = profile.moistureMax - profile.moistureMin;
  const tempSpan = profile.tempMax - profile.tempMin;
  let moisture = profile.moistureMin + width * rand(0.4, 0.6);
  let air = profile.tempMin + tempSpan * rand(0.4, 0.65);
  let recent = rand(3, 8);

  if (scenario === 'warning') {
    moisture = profile.moistureMin - width * 0.18;
    recent = 0.4;
  }
  if (scenario === 'critical') {
    air = profile.tempMax + 6;
    moisture = profile.moistureMin - width * 0.08;
    recent = 0.2;
  }

  return {
    soilMoisture: round(moisture, 1),
    soilTemperature: round(air * 0.92 + 1.5, 1),
    soilPh: round(rand(6.2, 6.9), 2),
    airTemperature: round(air, 1),
    humidity: round(rand(55, 70), 1),
    rainRate: 0,
    recentRainfallMm: round(recent, 1),
    lightIntensity: round(Math.max(20, lightShape(new Date()) * 0.8 + 10), 1)
  };
}

function latestValue(type: SensorKind, state: PlotState): number {
  switch (type) {
    case 'SOIL_MOISTURE':
      return state.soilMoisture;
    case 'SOIL_TEMPERATURE':
      return state.soilTemperature;
    case 'AIR_TEMPERATURE':
      return state.airTemperature;
    case 'HUMIDITY':
      return state.humidity;
    case 'RAINFALL':
      return 0;
    case 'SOIL_PH':
      return state.soilPh;
    case 'LIGHT_INTENSITY':
      return state.lightIntensity;
    case 'WATER_LEVEL':
      return 72;
    case 'ENERGY_CONSUMPTION':
      return 0.8;
  }
}

function historicValue(type: SensorKind, latest: number, stepsAgo: number, at: Date, now: Date): number {
  const hoursAgo = (stepsAgo * STEP_MIN) / 60;
  let value = latest;
  switch (type) {
    case 'SOIL_MOISTURE':
      value = latest + 0.6 * (hoursAgo % 10) + rand(-0.4, 0.4);
      break;
    case 'SOIL_TEMPERATURE':
      value = latest + (tempShape(at) - tempShape(now)) * 0.5 + rand(-0.15, 0.15);
      break;
    case 'AIR_TEMPERATURE':
      value = latest + (tempShape(at) - tempShape(now)) + rand(-0.25, 0.25);
      break;
    case 'HUMIDITY':
      value = latest - (tempShape(at) - tempShape(now)) * 1.8 + rand(-0.8, 0.8);
      break;
    case 'RAINFALL':
      value = RAIN_HOURS_AGO.includes(Math.floor(hoursAgo)) ? rand(3, 8) : 0;
      break;
    case 'SOIL_PH':
      value = latest + rand(-0.03, 0.03);
      break;
    case 'LIGHT_INTENSITY':
      value = Math.max(0, lightShape(at) + rand(-3, 3));
      break;
    case 'WATER_LEVEL':
      value = latest + 0.2 * hoursAgo + rand(-0.2, 0.2);
      break;
    case 'ENERGY_CONSUMPTION':
      value = 0.6 + rand(0, 1.4);
      break;
  }
  const [min, max] = PHYSICAL_LIMITS[type];
  return round(clamp(value, min, max), type === 'SOIL_PH' ? 2 : 1);
}

async function clearAll(): Promise<void> {
  await prisma.simulationResult.deleteMany();
  await prisma.simulation.deleteMany();
  await prisma.recommendation.deleteMany();
  await prisma.alert.deleteMany();
  await prisma.irrigationEvent.deleteMany();
  await prisma.irrigationZone.deleteMany();
  await prisma.sensorReading.deleteMany();
  await prisma.sensor.deleteMany();
  await prisma.digitalTwinState.deleteMany();
  await prisma.weatherReading.deleteMany();
  await prisma.crop.deleteMany();
  await prisma.plot.deleteMany();
  await prisma.farm.deleteMany();
  await prisma.user.deleteMany();
}

async function main(): Promise<void> {
  console.log('Clearing existing demo data...');
  await clearAll();

  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600000);

  console.log('Creating operator user...');
  const user = await prisma.user.create({
    data: {
      email: 'operator@agritwin.local',
      passwordHash: await bcrypt.hash('Operator123', 12),
      name: 'Farm Operator',
      role: 'ADMIN'
    }
  });

  console.log('Creating farm...');
  const farm = await prisma.farm.create({
    data: { name: 'Green Valley Demo Farm', location: 'Nashik, Maharashtra, India', totalAreaHa: 42.5, reservoirCapacityL: 60000 }
  });

  for (const seed of PLOTS) {
    console.log(`Creating Plot ${seed.code} (${seed.crop})...`);
    const profile = profileFor(seed.crop);
    const state = initialState(seed.crop, seed.scenario);
    const condition = evaluateCropCondition(state, profile);
    const defaults = CROP_DEFAULTS[seed.crop];

    const plot = await prisma.plot.create({
      data: {
        farmId: farm.id,
        code: seed.code,
        name: `Plot ${seed.code}`,
        areaHa: seed.areaHa,
        soilType: seed.soil,
        rowIndex: seed.row,
        colIndex: seed.col
      }
    });

    const planting = hoursAgo(seed.ageDays * 24);
    await prisma.crop.create({
      data: {
        plotId: plot.id,
        cropType: seed.crop,
        plantingDate: planting,
        expectedHarvestDate: new Date(planting.getTime() + defaults.growthDays * 86400000),
        growthStage: seed.stage,
        waterRequirementMm: profile.waterRequirementMm,
        preferredTempMinC: profile.tempMin,
        preferredTempMaxC: profile.tempMax,
        preferredMoistureMin: profile.moistureMin,
        preferredMoistureMax: profile.moistureMax,
        healthStatus: condition.health,
        estimatedYieldKg: estimateYieldKg(seed.crop, seed.areaHa, condition.stressIndex),
        isActive: true
      }
    });

    await prisma.digitalTwinState.create({
      data: {
        plotId: plot.id,
        soilMoisture: state.soilMoisture,
        soilTemperature: state.soilTemperature,
        soilPh: state.soilPh,
        airTemperature: state.airTemperature,
        humidity: state.humidity,
        rainfall: 0,
        recentRainfallMm: state.recentRainfallMm,
        lightIntensity: state.lightIntensity,
        stressIndex: condition.stressIndex,
        irrigationStatus: 'OFF',
        cropHealth: condition.health,
        riskLevel: condition.riskLevel
      }
    });

    const types: SensorKind[] = seed.code === 'A' ? [...PLOT_SENSOR_TYPES, ...UTILITY_SENSOR_TYPES] : PLOT_SENSOR_TYPES;
    for (const type of types) {
      const def = sensorDefinition(type, profile);
      const latest = latestValue(type, state);
      const readings: Array<{ value: number; status: 'NORMAL' | 'WARNING' | 'CRITICAL'; timestamp: Date }> = [];
      for (let step = POINTS - 1; step >= 0; step--) {
        const at = new Date(now.getTime() - step * STEP_MIN * 60000);
        const value = step === 0 ? round(latest, type === 'SOIL_PH' ? 2 : 1) : historicValue(type, latest, step, at, now);
        readings.push({ value, status: readingStatus(value, def.normalMin, def.normalMax), timestamp: at });
      }
      const last = readings[readings.length - 1];
      const sensor = await prisma.sensor.create({
        data: {
          plotId: plot.id,
          type,
          unit: def.unit,
          normalMin: def.normalMin,
          normalMax: def.normalMax,
          status: 'ACTIVE',
          lastValue: last.value,
          lastReadingAt: last.timestamp
        }
      });
      await prisma.sensorReading.createMany({ data: readings.map((r) => ({ ...r, sensorId: sensor.id })) });
    }

    const zone = await prisma.irrigationZone.create({
      data: {
        plotId: plot.id,
        mode: seed.mode,
        moistureThreshold: profile.moistureMin,
        isIrrigating: false,
        waterUsedTotalL: 0
      }
    });

    let totalWater = 0;
    const eventCount = seed.scenario === 'healthy' ? 3 : 2;
    for (let i = 0; i < eventCount; i++) {
      const startHoursAgo = 3 + i * 7 + rand(0, 3);
      const duration = Math.round(rand(8, 24));
      const water = duration * 15;
      totalWater += water;
      await prisma.irrigationEvent.create({
        data: {
          zoneId: zone.id,
          triggeredBy: seed.mode === 'AUTO' ? 'AUTO' : 'MANUAL',
          startedByUserId: seed.mode === 'AUTO' ? null : user.id,
          startedAt: hoursAgo(startHoursAgo),
          endedAt: new Date(hoursAgo(startHoursAgo).getTime() + duration * 60000),
          durationMinutes: duration,
          waterUsedL: water
        }
      });
    }
    await prisma.irrigationZone.update({ where: { id: zone.id }, data: { waterUsedTotalL: totalWater + Math.round(rand(800, 2400)) } });

    const candidates = evaluatePlotAlerts({ plotName: `Plot ${seed.code}`, state, profile, irrigating: false });
    for (const c of candidates) {
      await prisma.alert.create({
        data: {
          plotId: plot.id,
          severity: c.severity,
          type: c.type,
          message: c.message,
          cause: c.cause,
          trigger: c.trigger,
          value: c.value,
          status: 'ACTIVE',
          createdAt: hoursAgo(0.3),
          recommendations: {
            create: { plotId: plot.id, title: c.recommendation.title, description: c.recommendation.description, action: c.recommendation.action }
          }
        }
      });
    }

    if (seed.scenario === 'healthy' && ['A', 'C', 'D'].includes(seed.code)) {
      await prisma.alert.create({
        data: {
          plotId: plot.id,
          severity: 'WARNING',
          type: 'LOW_SOIL_MOISTURE',
          message: `Soil moisture in Plot ${seed.code} dipped below the preferred range.`,
          cause: 'Soil moisture fell below the preferred minimum during the afternoon heat',
          trigger: `Soil moisture < ${profile.moistureMin}% (preferred minimum)`,
          value: round(profile.moistureMin - 3, 1),
          status: 'RESOLVED',
          createdAt: hoursAgo(14),
          acknowledgedAt: hoursAgo(13.8),
          acknowledgedById: user.id,
          resolvedAt: hoursAgo(13.2),
          recommendations: {
            create: { plotId: plot.id, title: 'Increase irrigation', description: 'Soil moisture was below the preferred minimum.', action: `Start an irrigation cycle for Plot ${seed.code}.` }
          }
        }
      });
    }
  }

  console.log('Creating weather history...');
  const weather = [];
  for (let step = POINTS - 1; step >= 0; step--) {
    const at = new Date(now.getTime() - step * STEP_MIN * 60000);
    const h = (step * STEP_MIN) / 60;
    const raining = RAIN_HOURS_AGO.includes(Math.floor(h));
    weather.push({
      farmId: farm.id,
      temperature: round(27 + tempShape(at) - (raining ? 3 : 0) + rand(-0.3, 0.3), 1),
      humidity: round(clamp(65 - 1.8 * tempShape(at) + (raining ? 20 : 0) + rand(-1, 1), 20, 98), 1),
      rainfall: raining ? round(rand(3, 8), 1) : 0,
      windSpeedKmh: round(rand(5, 14), 1),
      lightIntensity: round(Math.max(0, lightShape(at) * (raining ? 0.4 : 1)), 1),
      timestamp: at
    });
  }
  await prisma.weatherReading.createMany({ data: weather });

  console.log('Seed complete.');
  console.log(`Operator: ${user.email} (password: Operator123)`);
  console.log(`Farm: ${farm.name} with ${PLOTS.length} plots`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
