import type { Request, Response } from 'express';
import { sendSuccess } from '../utils/apiResponse';
import { acknowledgeAlert, getAlert, listAlerts, resolveAlert } from '../services/alertService';
import type { AlertListQuery } from '../validators/alert.validators';

export async function list(req: Request, res: Response): Promise<void> {
  sendSuccess(res, await listAlerts(req.query as unknown as AlertListQuery), 'Alerts retrieved.');
}

export async function detail(req: Request, res: Response): Promise<void> {
  sendSuccess(res, await getAlert(String(req.params.id)), 'Alert retrieved.');
}

export async function acknowledge(req: Request, res: Response): Promise<void> {
  sendSuccess(res, await acknowledgeAlert(String(req.params.id)), 'Alert acknowledged.');
}

export async function resolve(req: Request, res: Response): Promise<void> {
  sendSuccess(res, await resolveAlert(String(req.params.id)), 'Alert resolved.');
}
