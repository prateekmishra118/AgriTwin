import type { Prisma } from '@prisma/client';
import { prisma } from '../database/prisma';
import { twinEngine } from '../digitalTwin/engineInstance';
import { ApiError } from '../middleware/errorHandler';
import { broadcast } from '../websocket/socket';
import type { AlertListQuery } from '../validators/alert.validators';
import { currentSimTime } from './engineAccess';

const OPEN_STATUSES: Array<'ACTIVE' | 'ACKNOWLEDGED'> = ['ACTIVE', 'ACKNOWLEDGED'];

const listInclude = { plot: { select: { id: true, code: true, name: true } } } satisfies Prisma.AlertInclude;

export async function listAlerts(query: AlertListQuery) {
  const where: Prisma.AlertWhereInput = {};
  if (query.status === 'OPEN') where.status = { in: OPEN_STATUSES };
  else if (query.status) where.status = query.status;
  if (query.severity) where.severity = query.severity;
  if (query.plotId) where.plotId = query.plotId;
  if (query.type) where.type = query.type;
  if (query.search) {
    where.OR = [
      { message: { contains: query.search, mode: 'insensitive' } },
      { plot: { name: { contains: query.search, mode: 'insensitive' } } }
    ];
  }

  let orderBy: Prisma.AlertOrderByWithRelationInput[];
  if (query.sortBy === 'severity') orderBy = [{ severity: query.sortDir }, { createdAt: 'desc' }];
  else if (query.sortBy === 'status') orderBy = [{ status: query.sortDir }, { createdAt: 'desc' }];
  else orderBy = [{ createdAt: query.sortDir }];

  const [items, total, openBySeverity] = await Promise.all([
    prisma.alert.findMany({
      where,
      orderBy,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: listInclude
    }),
    prisma.alert.count({ where }),
    prisma.alert.groupBy({ by: ['severity'], where: { status: { in: OPEN_STATUSES } }, _count: { _all: true } })
  ]);

  const counts = { critical: 0, warning: 0, info: 0, open: 0 };
  for (const row of openBySeverity) {
    const n = row._count._all;
    counts.open += n;
    if (row.severity === 'CRITICAL') counts.critical = n;
    if (row.severity === 'WARNING') counts.warning = n;
    if (row.severity === 'INFO') counts.info = n;
  }

  return {
    items: items.map((a) => ({
      id: a.id,
      severity: a.severity,
      type: a.type,
      message: a.message,
      value: a.value,
      status: a.status,
      createdAt: a.createdAt,
      acknowledgedAt: a.acknowledgedAt,
      resolvedAt: a.resolvedAt,
      plot: a.plot
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
    counts
  };
}

export async function getAlert(id: string) {
  const alert = await prisma.alert.findUnique({
    where: { id },
    include: { ...listInclude, recommendations: { orderBy: { createdAt: 'asc' } } }
  });
  if (!alert) throw new ApiError(404, 'Alert not found.');

  const history = await prisma.alert.findMany({
    where: { plotId: alert.plotId, type: alert.type, id: { not: id } },
    orderBy: { createdAt: 'desc' },
    take: 8,
    select: { id: true, severity: true, status: true, value: true, createdAt: true, resolvedAt: true }
  });

  let currentReadings: unknown = null;
  if (twinEngine.isReady()) {
    try {
      currentReadings = twinEngine.getPlot(alert.plotId).state;
    } catch {
      currentReadings = null;
    }
  }

  return {
    id: alert.id,
    severity: alert.severity,
    type: alert.type,
    message: alert.message,
    cause: alert.cause,
    trigger: alert.trigger,
    value: alert.value,
    status: alert.status,
    createdAt: alert.createdAt,
    acknowledgedAt: alert.acknowledgedAt,
    resolvedAt: alert.resolvedAt,
    plot: alert.plot,
    recommendations: alert.recommendations.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      action: r.action
    })),
    currentReadings,
    history
  };
}

export async function acknowledgeAlert(id: string) {
  const alert = await prisma.alert.findUnique({ where: { id }, select: { id: true, status: true } });
  if (!alert) throw new ApiError(404, 'Alert not found.');
  if (alert.status === 'RESOLVED') throw new ApiError(409, 'This alert is already resolved.');
  if (alert.status === 'ACTIVE') {
    await prisma.alert.update({
      where: { id },
      data: {
        status: 'ACKNOWLEDGED',
        acknowledgedAt: currentSimTime(),
        acknowledgedById: twinEngine.getActingUserId()
      }
    });
    broadcast('alert:updated', { id, status: 'ACKNOWLEDGED' });
  }
  return getAlert(id);
}

export async function resolveAlert(id: string) {
  const alert = await prisma.alert.findUnique({ where: { id }, select: { id: true, status: true, plotId: true } });
  if (!alert) throw new ApiError(404, 'Alert not found.');
  if (alert.status !== 'RESOLVED') {
    await prisma.alert.update({ where: { id }, data: { status: 'RESOLVED', resolvedAt: currentSimTime() } });
    if (twinEngine.isReady()) twinEngine.notifyAlertResolved(id);
    broadcast('alert:resolved', { id, plotId: alert.plotId, auto: false });
  }
  return getAlert(id);
}
