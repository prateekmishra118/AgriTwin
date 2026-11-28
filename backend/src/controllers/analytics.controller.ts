import type { Request, Response } from 'express';
import { sendSuccess } from '../utils/apiResponse';
import { getAnalytics } from '../analytics/analyticsService';
import type { AnalyticsQuery } from '../validators/analytics.validators';

export async function analytics(req: Request, res: Response): Promise<void> {
  sendSuccess(res, await getAnalytics(req.query as unknown as AnalyticsQuery), 'Analytics retrieved.');
}
