import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

type NodeEnv = 'development' | 'test' | 'production';

interface AppConfig {
  nodeEnv: NodeEnv;
  isProduction: boolean;
  port: number;
  clientUrl: string;
  databaseUrl: string | undefined;
  simulatorTickMs: number;
  simulatorAutostart: boolean;
  simulatorPersistEveryTicks: number;
}

function readNodeEnv(): NodeEnv {
  const raw = process.env.NODE_ENV;
  if (raw === 'production' || raw === 'test') return raw;
  return 'development';
}

function readNumber(raw: string | undefined, fallback: number, min: number): number {
  const parsed = raw ? Number(raw) : NaN;
  return !raw || Number.isNaN(parsed) || parsed < min ? fallback : parsed;
}

export const config: AppConfig = {
  nodeEnv: readNodeEnv(),
  isProduction: readNodeEnv() === 'production',
  port: readNumber(process.env.PORT, 4000, 1),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL || undefined,
  simulatorTickMs: readNumber(process.env.SIMULATOR_TICK_MS, 3000, 500),
  simulatorAutostart: process.env.SIMULATOR_AUTOSTART !== 'false',
  simulatorPersistEveryTicks: Math.floor(readNumber(process.env.SIMULATOR_PERSIST_EVERY, 5, 1))
};

export function logConfigWarnings(): void {
  if (!config.databaseUrl) {
    console.warn('DATABASE_URL is not set — DB-backed routes will fail.');
  }
}
