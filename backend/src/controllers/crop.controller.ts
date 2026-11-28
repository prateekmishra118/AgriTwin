import type { Request, Response } from 'express';
import { sendSuccess } from '../utils/apiResponse';
import { listCrops } from '../services/cropService';

export async function crops(_req: Request, res: Response): Promise<void> {
  sendSuccess(res, await listCrops(), 'Crops retrieved.');
}
