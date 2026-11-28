import { prisma } from '../database/prisma';
import { twinEngine } from '../digitalTwin/engineInstance';
import { estimateIrrigation } from '../digitalTwin/irrigationLogic';
import type { IrrigationActionInput } from '../validators/irrigation.validators';
import { guard } from './engineAccess';

export async function getIrrigationOverview() {
  const snap = await guard(() => twinEngine.getSnapshot());
  const zones = snap.plots.map((p) => ({
    plotId: p.id,
    plotCode: p.code,
    plotName: p.name,
    cropType: p.crop?.cropType ?? null,
    mode: p.irrigation.mode,
    moistureThreshold: p.irrigation.moistureThreshold,
    currentMoisture: p.state.soilMoisture,
    status: p.irrigation.isIrrigating ? 'IRRIGATING' : p.irrigation.mode === 'OFF' ? 'OFF' : 'IDLE',
    isIrrigating: p.irrigation.isIrrigating,
    elapsedMinutes: p.irrigation.elapsedMinutes,
    targetMinutes: p.irrigation.targetMinutes,
    waterUsedTotalL: p.irrigation.waterUsedTotalL
  }));

  const events = await prisma.irrigationEvent.findMany({
    orderBy: { startedAt: 'desc' },
    take: 40,
    include: { zone: { select: { plot: { select: { id: true, code: true, name: true } } } } }
  });

  return {
    summary: {
      waterUsedTodayL: snap.farm.waterUsedTodayL,
      reservoirPercent: snap.farm.reservoirPercent,
      reservoirCapacityL: snap.farm.reservoirCapacityL,
      irrigatingNow: zones.filter((z) => z.isIrrigating).length
    },
    zones,
    events: events.map((e) => ({
      id: e.id,
      plotId: e.zone.plot.id,
      plotCode: e.zone.plot.code,
      plotName: e.zone.plot.name,
      triggeredBy: e.triggeredBy,
      startedAt: e.startedAt,
      endedAt: e.endedAt,
      durationMinutes: e.durationMinutes,
      waterUsedL: e.waterUsedL
    }))
  };
}

export function getIrrigationEstimate(minutes: number) {
  return estimateIrrigation(minutes);
}

export async function performIrrigationAction(input: IrrigationActionInput) {
  return guard(async () => {
    let estimate: { durationMinutes: number; waterUsedL: number } | null = null;
    if (input.action === 'START') {
      estimate = await twinEngine.startManualIrrigation(input.plotId, input.durationMinutes, twinEngine.getActingUserId());
    } else if (input.action === 'STOP') {
      await twinEngine.stopIrrigation(input.plotId);
    } else {
      await twinEngine.setIrrigationMode(input.plotId, input.mode, input.moistureThreshold);
    }
    return { plot: twinEngine.getPlot(input.plotId), estimate };
  });
}
