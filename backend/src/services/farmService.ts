import { prisma } from '../database/prisma';
import { twinEngine } from '../digitalTwin/engineInstance';
import { ApiError } from '../middleware/errorHandler';
import { guard } from './engineAccess';

export async function getFarm() {
  return guard(() => {
    const snap = twinEngine.getSnapshot();
    return {
      farm: snap.farm,
      environment: snap.environment,
      simulator: snap.simulator,
      simTime: snap.simTime
    };
  });
}

export async function getTwinState() {
  return guard(() => twinEngine.getSnapshot());
}

export async function listPlots() {
  return guard(() => twinEngine.getSnapshot().plots);
}

export async function getPlotDetail(plotId: string) {
  const plot = await guard(() => twinEngine.getPlot(plotId));
  const sensors = await guard(() => twinEngine.getSnapshot().sensors.filter((s) => s.plotId === plotId));

  const [alerts, events, recommendations] = await Promise.all([
    prisma.alert.findMany({
      where: { plotId },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: { id: true, severity: true, type: true, message: true, status: true, createdAt: true }
    }),
    prisma.irrigationEvent.findMany({
      where: { zone: { plotId } },
      orderBy: { startedAt: 'desc' },
      take: 5,
      select: { id: true, triggeredBy: true, startedAt: true, endedAt: true, durationMinutes: true, waterUsedL: true }
    }),
    prisma.recommendation.findMany({
      where: { plotId, alert: { status: { in: ['ACTIVE', 'ACKNOWLEDGED'] } } },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { id: true, title: true, description: true, action: true }
    })
  ]);

  if (!plot) throw new ApiError(404, 'Plot not found.');
  return { plot, sensors, alerts, irrigationEvents: events, recommendations };
}
