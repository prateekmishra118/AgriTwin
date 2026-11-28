import type { Request, Response } from 'express';
import { sendSuccess } from '../utils/apiResponse';
import { getReadings, listSensors } from '../services/sensorService';
import type { ReadingsQuery, SensorListQuery } from '../validators/sensor.validators';

export async function sensors(req: Request, res: Response): Promise<void> {
  sendSuccess(res, await listSensors(req.query as unknown as SensorListQuery), 'Sensors retrieved.');
}

export async function readings(req: Request, res: Response): Promise<void> {
  sendSuccess(res, await getReadings(req.query as unknown as ReadingsQuery), 'Sensor readings retrieved.');
}
