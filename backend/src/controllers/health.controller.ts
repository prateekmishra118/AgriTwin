import type { Request, Response } from 'express';
import { sendSuccess } from '../utils/apiResponse';
import { testDatabaseConnection } from '../database/prisma';
import { twinEngine } from '../digitalTwin/engineInstance';

export async function getHealth(_req: Request, res: Response): Promise<void> {
  const databaseConnected = await testDatabaseConnection();
  const ready = twinEngine.isReady();

  sendSuccess(
    res,
    {
      uptimeSeconds: Math.round(process.uptime()),
      database: databaseConnected ? 'connected' : 'disconnected',
      digitalTwin: ready ? 'initialized' : 'not_initialized',
      simulator: ready ? twinEngine.getStatus().state : 'UNAVAILABLE'
    },
    'AgriTwin API is running.'
  );
}
