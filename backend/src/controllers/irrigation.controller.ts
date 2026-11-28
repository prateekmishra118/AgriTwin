import type { Request, Response } from 'express';
import { sendSuccess } from '../utils/apiResponse';
import { getIrrigationEstimate, getIrrigationOverview, performIrrigationAction } from '../services/irrigationService';
import type { EstimateQuery, IrrigationActionInput } from '../validators/irrigation.validators';

export async function overview(_req: Request, res: Response): Promise<void> {
  sendSuccess(res, await getIrrigationOverview(), 'Irrigation overview retrieved.');
}

export async function estimate(req: Request, res: Response): Promise<void> {
  const { minutes } = req.query as unknown as EstimateQuery;
  sendSuccess(res, getIrrigationEstimate(minutes), 'Irrigation estimate calculated.');
}

export async function act(req: Request, res: Response): Promise<void> {
  const result = await performIrrigationAction(req.body as IrrigationActionInput);
  sendSuccess(res, result, 'Irrigation command applied.');
}
