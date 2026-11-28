import type { Request, Response } from 'express';
import { sendSuccess } from '../utils/apiResponse';
import { getFarm, getPlotDetail, getTwinState, listPlots } from '../services/farmService';

export async function farm(_req: Request, res: Response): Promise<void> {
  sendSuccess(res, await getFarm(), 'Farm retrieved.');
}

export async function twinState(_req: Request, res: Response): Promise<void> {
  sendSuccess(res, await getTwinState(), 'Digital twin state retrieved.');
}

export async function plots(_req: Request, res: Response): Promise<void> {
  sendSuccess(res, await listPlots(), 'Plots retrieved.');
}

export async function plot(req: Request, res: Response): Promise<void> {
  sendSuccess(res, await getPlotDetail(String(req.params.id)), 'Plot retrieved.');
}
