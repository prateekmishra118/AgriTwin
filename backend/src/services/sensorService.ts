import { prisma } from '../database/prisma';
import { twinEngine } from '../digitalTwin/engineInstance';
import { ApiError } from '../middleware/errorHandler';
import type { ReadingsQuery, SensorListQuery } from '../validators/sensor.validators';
import { guard, windowFor } from './engineAccess';

export async function listSensors(query: SensorListQuery) {
  return guard(() => {
    const search = query.search?.toLowerCase();
    return twinEngine
      .getSnapshot()
      .sensors.filter((s) => (query.plotId ? s.plotId === query.plotId : true))
      .filter((s) => (query.type ? s.type === query.type : true))
      .filter((s) => (query.status ? s.status === query.status : true))
      .filter((s) =>
        search ? `${s.plotName} ${s.type.replace(/_/g, ' ')} ${s.unit}`.toLowerCase().includes(search) : true
      );
  });
}

export async function getReadings(query: ReadingsQuery) {
  const sensor = query.sensorId
    ? await prisma.sensor.findUnique({
        where: { id: query.sensorId },
        include: { plot: { select: { code: true, name: true } } }
      })
    : await prisma.sensor.findUnique({
        where: { plotId_type: { plotId: query.plotId as string, type: query.type as NonNullable<typeof query.type> } },
        include: { plot: { select: { code: true, name: true } } }
      });

  if (!sensor) throw new ApiError(404, 'Sensor not found.');

  const { start, end } = windowFor(query.range);
  const rows = await prisma.sensorReading.findMany({
    where: { sensorId: sensor.id, timestamp: { gte: start, lte: end } },
    orderBy: { timestamp: 'asc' },
    take: 5000,
    select: { value: true, status: true, timestamp: true }
  });

  const stride = Math.max(1, Math.ceil(rows.length / query.limit));
  const points = rows.filter((_, index) => index % stride === 0).map((r) => ({
    timestamp: r.timestamp.toISOString(),
    value: r.value,
    status: r.status
  }));

  return {
    sensor: {
      id: sensor.id,
      type: sensor.type,
      unit: sensor.unit,
      normalMin: sensor.normalMin,
      normalMax: sensor.normalMax,
      plotCode: sensor.plot.code,
      plotName: sensor.plot.name
    },
    range: query.range,
    totalPoints: rows.length,
    points
  };
}
