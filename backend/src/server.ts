import { createServer } from 'node:http';
import { config, logConfigWarnings } from './config/env';
import { createApp } from './app';
import { initSocket } from './websocket/socket';
import { testDatabaseConnection, disconnectDatabase } from './database/prisma';
import { twinEngine } from './digitalTwin/engineInstance';

async function startServer(): Promise<void> {
  logConfigWarnings();

  const app = createApp();
  const httpServer = createServer(app);

  initSocket(httpServer, (socket) => {
    if (twinEngine.isReady()) {
      socket.emit('twin:update', twinEngine.getSnapshot());
      socket.emit('simulator:status', twinEngine.getStatus());
    }
  });

  httpServer.listen(config.port, async () => {
    console.log(`AgriTwin API running at http://localhost:${config.port}`);
    console.log(`Health check: http://localhost:${config.port}/api/health`);
    console.log(`WebSocket: ws://localhost:${config.port}`);
    console.log(`Environment: ${config.nodeEnv}`);

    const dbConnected = await testDatabaseConnection();
    if (!dbConnected) {
      console.log('Could not reach the database — run `npm run prisma:migrate` after setting DATABASE_URL.');
      return;
    }
    console.log('Database connection verified.');

    try {
      const ready = await twinEngine.init();
      if (!ready) {
        console.log('No farm found in the database — run `npm run db:seed` to load the demo farm.');
        return;
      }
      console.log('Digital twin initialized.');
      if (config.simulatorAutostart) {
        twinEngine.start();
        console.log(`Sensor simulator running (tick ${config.simulatorTickMs} ms).`);
      } else {
        console.log('Sensor simulator is paused (SIMULATOR_AUTOSTART=false).');
      }
    } catch (err) {
      console.error('Digital twin initialization failed:', err instanceof Error ? err.message : err);
    }
  });

  async function shutdown(signal: string): Promise<void> {
    console.log(`\n${signal} received. Shutting down...`);
    httpServer.close();
    await twinEngine.stop();
    await disconnectDatabase();
    process.exit(0);
  }

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

startServer();
