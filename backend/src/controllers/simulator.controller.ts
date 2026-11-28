import type { Request, Response } from 'express';
import { sendSuccess } from '../utils/apiResponse';
import {
  getSimulatorStatus,
  initializeTwin,
  injectSensorFault,
  pauseSimulator,
  resetSimulator,
  setSimulatorSpeed,
  startSimulator
} from '../services/simulatorService';

export async function status(_req: Request, res: Response): Promise<void> {
  sendSuccess(res, await getSimulatorStatus(), 'Simulator status retrieved.');
}

export async function start(_req: Request, res: Response): Promise<void> {
  sendSuccess(res, await startSimulator(), 'Simulator started.');
}

export async function pause(_req: Request, res: Response): Promise<void> {
  sendSuccess(res, await pauseSimulator(), 'Simulator paused.');
}

export async function reset(_req: Request, res: Response): Promise<void> {
  sendSuccess(res, await resetSimulator(), 'Simulator reset.');
}

export async function speed(req: Request, res: Response): Promise<void> {
  sendSuccess(res, await setSimulatorSpeed((req.body as { speed: number }).speed), 'Simulator speed updated.');
}

export async function fault(req: Request, res: Response): Promise<void> {
  const { sensorId, ticks } = req.body as { sensorId: string; ticks: number };
  sendSuccess(res, await injectSensorFault(sensorId, ticks), 'Sensor fault injected.');
}

export async function initialize(_req: Request, res: Response): Promise<void> {
  sendSuccess(res, await initializeTwin(), 'Digital twin initialization attempted.');
}
