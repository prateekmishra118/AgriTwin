import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import type { Socket } from 'socket.io';
import { config } from '../config/env';

let io: SocketIOServer | undefined;

export function initSocket(httpServer: HttpServer, onConnect?: (socket: Socket) => void): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: config.clientUrl,
      credentials: true
    }
  });

  io.on('connection', (socket) => {
    console.log(`Client connected: ${socket.id}`);
    socket.emit('connection:ack', { message: 'Connected to AgriTwin digital twin stream.' });
    try {
      onConnect?.(socket);
    } catch (err) {
      console.error('Socket onConnect handler failed:', err instanceof Error ? err.message : err);
    }
    socket.on('disconnect', (reason) => {
      console.log(`Client disconnected: ${socket.id} (${reason})`);
    });
  });

  return io;
}

export function getIO(): SocketIOServer {
  if (!io) {
    throw new Error('Socket.IO server has not been initialized yet. Call initSocket() in server.ts first.');
  }
  return io;
}

export function broadcast(event: string, payload: unknown): void {
  if (!io) return;
  io.emit(event, payload);
}
