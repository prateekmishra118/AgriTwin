import { config } from '../config/env';
import { twinEngine } from '../digitalTwin/engineInstance';
import { guard } from './engineAccess';

export async function getSimulatorStatus() {
  return guard(() => twinEngine.getStatus());
}

export async function startSimulator() {
  return guard(() => {
    twinEngine.start();
    return twinEngine.getStatus();
  });
}

export async function pauseSimulator() {
  return guard(() => {
    twinEngine.pause();
    return twinEngine.getStatus();
  });
}

export async function resetSimulator() {
  return guard(async () => {
    await twinEngine.reset();
    return twinEngine.getStatus();
  });
}

export async function setSimulatorSpeed(speed: number) {
  return guard(() => {
    twinEngine.setSpeed(speed);
    return twinEngine.getStatus();
  });
}

export async function injectSensorFault(sensorId: string, ticks: number) {
  return guard(() => {
    twinEngine.injectSensorFault(sensorId, ticks);
    return { sensorId, ticks };
  });
}

export async function initializeTwin() {
  const ready = twinEngine.isReady() ? true : await twinEngine.init();
  if (ready && !twinEngine.getStatus().state.startsWith('RUN') && config.simulatorAutostart) {
    twinEngine.start();
  }
  return { ready, status: ready ? twinEngine.getStatus() : null };
}
