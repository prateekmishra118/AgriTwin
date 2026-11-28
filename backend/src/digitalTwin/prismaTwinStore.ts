import { prisma } from '../database/prisma';
import { profileFor } from './cropProfiles';
import type {
  LoadedPlot,
  TickBatch,
  TwinSnapshot,
  TwinStore
} from './engineTypes';
import type { AlertCandidate } from './alertRules';
import type { IrrigationModeValue } from './types';

const CHUNK_SIZE = 8;

async function runChunked(tasks: Array<() => Promise<unknown>>): Promise<void> {
  for (let i = 0; i < tasks.length; i += CHUNK_SIZE) {
    await Promise.all(tasks.slice(i, i + CHUNK_SIZE).map((t) => t()));
  }
}

export class PrismaTwinStore implements TwinStore {
  private farmId: string | null = null;
  private zoneIds = new Map<string, string>();

  async loadSnapshot(): Promise<TwinSnapshot | null> {
    const farm = await prisma.farm.findFirst({
      orderBy: { createdAt: 'asc' },
      include: {
        plots: {
          orderBy: [{ rowIndex: 'asc' }, { colIndex: 'asc' }],
          include: {
            crops: { where: { isActive: true }, orderBy: { createdAt: 'desc' }, take: 1 },
            sensors: { orderBy: { createdAt: 'asc' } },
            twinState: true,
            irrigationZone: true
          }
        }
      }
    });
    if (!farm) return null;

    this.farmId = farm.id;
    this.zoneIds.clear();

    const plots: LoadedPlot[] = [];
    for (const p of farm.plots) {
      if (!p.twinState || !p.irrigationZone) {
        console.warn(`Plot ${p.code} has no twin state or irrigation zone — skipped. Re-run the seed script.`);
        continue;
      }
      this.zoneIds.set(p.id, p.irrigationZone.id);
      const crop = p.crops[0] ?? null;
      const profile = crop
        ? {
            cropType: crop.cropType,
            tempMin: crop.preferredTempMinC,
            tempMax: crop.preferredTempMaxC,
            moistureMin: crop.preferredMoistureMin,
            moistureMax: crop.preferredMoistureMax,
            waterRequirementMm: crop.waterRequirementMm
          }
        : profileFor('MAIZE');

      plots.push({
        meta: {
          id: p.id,
          code: p.code,
          name: p.name,
          areaHa: p.areaHa,
          soilType: p.soilType,
          rowIndex: p.rowIndex,
          colIndex: p.colIndex
        },
        crop: crop
          ? {
              id: crop.id,
              cropType: crop.cropType,
              growthStage: crop.growthStage,
              plantingDate: crop.plantingDate,
              expectedHarvestDate: crop.expectedHarvestDate
            }
          : null,
        profile,
        state: {
          soilMoisture: p.twinState.soilMoisture,
          soilTemperature: p.twinState.soilTemperature,
          soilPh: p.twinState.soilPh,
          airTemperature: p.twinState.airTemperature,
          humidity: p.twinState.humidity,
          rainRate: p.twinState.rainfall,
          recentRainfallMm: p.twinState.recentRainfallMm,
          lightIntensity: p.twinState.lightIntensity
        },
        zone: {
          mode: p.irrigationZone.mode,
          moistureThreshold: p.irrigationZone.moistureThreshold,
          waterUsedTotalL: p.irrigationZone.waterUsedTotalL
        },
        sensors: p.sensors.map((s) => ({
          id: s.id,
          type: s.type,
          unit: s.unit,
          normalMin: s.normalMin,
          normalMax: s.normalMax,
          lastValue: s.lastValue
        }))
      });
    }

    const openAlerts = await prisma.alert.findMany({
      where: { status: { in: ['ACTIVE', 'ACKNOWLEDGED'] } },
      select: { id: true, plotId: true, type: true, severity: true }
    });
    const latest = await prisma.sensorReading.aggregate({ _max: { timestamp: true } });
    const user = await prisma.user.findFirst({ orderBy: { createdAt: 'asc' }, select: { id: true } });

    const reservoirSensor = plots.flatMap((p) => p.sensors).find((s) => s.type === 'WATER_LEVEL');

    return {
      farm: {
        id: farm.id,
        name: farm.name,
        location: farm.location,
        totalAreaHa: farm.totalAreaHa,
        reservoirCapacityL: farm.reservoirCapacityL
      },
      plots,
      openAlerts,
      latestReadingTime: latest._max.timestamp,
      reservoirPercent: reservoirSensor?.lastValue ?? 80,
      actingUserId: user?.id ?? null
    };
  }

  async persistTick(batch: TickBatch): Promise<void> {
    const tasks: Array<() => Promise<unknown>> = [];

    for (const t of batch.twinStates) {
      tasks.push(() =>
        prisma.digitalTwinState.update({
          where: { plotId: t.plotId },
          data: {
            soilMoisture: t.state.soilMoisture,
            soilTemperature: t.state.soilTemperature,
            soilPh: t.state.soilPh,
            airTemperature: t.state.airTemperature,
            humidity: t.state.humidity,
            rainfall: t.state.rainRate,
            recentRainfallMm: t.state.recentRainfallMm,
            lightIntensity: t.state.lightIntensity,
            irrigationStatus: t.irrigationStatus,
            cropHealth: t.cropHealth,
            riskLevel: t.riskLevel,
            stressIndex: t.stressIndex
          }
        })
      );
    }
    for (const s of batch.sensorValues) {
      tasks.push(() =>
        prisma.sensor.update({
          where: { id: s.sensorId },
          data: { lastValue: s.value, lastReadingAt: s.at, status: s.status }
        })
      );
    }
    for (const c of batch.crops) {
      tasks.push(() =>
        prisma.crop.update({
          where: { id: c.cropId },
          data: { healthStatus: c.healthStatus, estimatedYieldKg: c.estimatedYieldKg }
        })
      );
    }
    for (const z of batch.zones) {
      tasks.push(() =>
        prisma.irrigationZone.update({
          where: { plotId: z.plotId },
          data: { isIrrigating: z.isIrrigating, waterUsedTotalL: z.waterUsedTotalL }
        })
      );
    }
    if (batch.readings.length > 0) {
      tasks.push(() => prisma.sensorReading.createMany({ data: batch.readings }));
    }
    if (batch.weather && this.farmId) {
      const farmId = this.farmId;
      const w = batch.weather;
      tasks.push(() => prisma.weatherReading.create({ data: { farmId, ...w } }));
    }

    await runChunked(tasks);
  }

  async createAlert(input: { plotId: string; candidate: AlertCandidate; createdAt: Date }): Promise<string> {
    const c = input.candidate;
    const alert = await prisma.alert.create({
      data: {
        plotId: input.plotId,
        severity: c.severity,
        type: c.type,
        message: c.message,
        cause: c.cause,
        trigger: c.trigger,
        value: c.value,
        status: 'ACTIVE',
        createdAt: input.createdAt,
        recommendations: {
          create: {
            plotId: input.plotId,
            title: c.recommendation.title,
            description: c.recommendation.description,
            action: c.recommendation.action
          }
        }
      },
      select: { id: true }
    });
    return alert.id;
  }

  async resolveAlert(alertId: string, resolvedAt: Date): Promise<void> {
    await prisma.alert.updateMany({
      where: { id: alertId, status: { not: 'RESOLVED' } },
      data: { status: 'RESOLVED', resolvedAt }
    });
  }

  async openIrrigationEvent(input: {
    plotId: string;
    triggeredBy: 'AUTO' | 'MANUAL' | 'SCENARIO';
    startedAt: Date;
    userId: string | null;
  }): Promise<string> {
    let zoneId = this.zoneIds.get(input.plotId);
    if (!zoneId) {
      const zone = await prisma.irrigationZone.findUnique({ where: { plotId: input.plotId }, select: { id: true } });
      if (!zone) throw new Error('Irrigation zone not found for plot.');
      zoneId = zone.id;
      this.zoneIds.set(input.plotId, zoneId);
    }
    const event = await prisma.irrigationEvent.create({
      data: {
        zoneId,
        triggeredBy: input.triggeredBy,
        startedByUserId: input.userId,
        startedAt: input.startedAt
      },
      select: { id: true }
    });
    return event.id;
  }

  async closeIrrigationEvent(eventId: string, endedAt: Date, durationMinutes: number, waterUsedL: number): Promise<void> {
    await prisma.irrigationEvent.update({
      where: { id: eventId },
      data: { endedAt, durationMinutes, waterUsedL }
    });
  }

  async closeStaleIrrigation(at: Date): Promise<void> {
    await prisma.irrigationEvent.updateMany({ where: { endedAt: null }, data: { endedAt: at } });
    await prisma.irrigationZone.updateMany({ where: { isIrrigating: true }, data: { isIrrigating: false } });
    await prisma.digitalTwinState.updateMany({
      where: { irrigationStatus: 'IRRIGATING' },
      data: { irrigationStatus: 'OFF' }
    });
  }

  async saveZoneConfig(plotId: string, mode: IrrigationModeValue, moistureThreshold: number): Promise<void> {
    await prisma.irrigationZone.update({ where: { plotId }, data: { mode, moistureThreshold } });
  }

  async pruneHistory(before: Date): Promise<void> {
    await prisma.sensorReading.deleteMany({ where: { timestamp: { lt: before } } });
    await prisma.weatherReading.deleteMany({ where: { timestamp: { lt: before } } });
  }

  async deleteFutureReadings(after: Date): Promise<void> {
    await prisma.sensorReading.deleteMany({ where: { timestamp: { gt: after } } });
    await prisma.weatherReading.deleteMany({ where: { timestamp: { gt: after } } });
  }
}
