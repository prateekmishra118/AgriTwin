import { prisma } from '../database/prisma';
import { twinEngine } from '../digitalTwin/engineInstance';
import type { WeatherEventInput, WeatherQuery } from '../validators/weather.validators';
import { guard, windowFor } from './engineAccess';

function impactStatements(env: ReturnType<typeof twinEngine.getSnapshot>['environment']): string[] {
  const statements: string[] = [];
  if (env.rainRateMmPerHour > 0) {
    statements.push('Rainfall is raising soil moisture, which reduces irrigation requirements and water consumption.');
  }
  if (env.temperature > 33 || env.heatwaveRemainingMin > 0) {
    statements.push('High temperature is increasing evapotranspiration and crop water demand.');
  }
  if (env.humidity > 85) {
    statements.push('High humidity raises fungal disease risk and lowers evaporation.');
  }
  if (env.lightIntensity < 5) {
    statements.push('It is night: evapotranspiration is minimal.');
  }
  if (statements.length === 0) {
    statements.push('Conditions are normal. No unusual environmental effect on the digital twin.');
  }
  return statements;
}

export async function getWeather(query: WeatherQuery) {
  const snapshot = await guard(() => twinEngine.getSnapshot());
  const { start, end } = windowFor(query.range);

  const farm = await prisma.farm.findFirst({ orderBy: { createdAt: 'asc' }, select: { id: true } });
  const rows = farm
    ? await prisma.weatherReading.findMany({
        where: { farmId: farm.id, timestamp: { gte: start, lte: end } },
        orderBy: { timestamp: 'asc' },
        take: 2000
      })
    : [];

  const stride = Math.max(1, Math.ceil(rows.length / 200));
  const history = rows
    .filter((_, i) => i % stride === 0)
    .map((r) => ({
      timestamp: r.timestamp.toISOString(),
      temperature: r.temperature,
      humidity: r.humidity,
      rainfall: r.rainfall,
      windSpeedKmh: r.windSpeedKmh,
      lightIntensity: r.lightIntensity
    }));

  return {
    current: snapshot.environment,
    impact: impactStatements(snapshot.environment),
    simTime: snapshot.simTime,
    range: query.range,
    history
  };
}

export async function triggerWeatherEvent(input: WeatherEventInput) {
  return guard(async () => {
    if (input.type === 'RAIN') {
      await twinEngine.applyEnvironmentEvent({
        type: 'RAIN',
        durationMinutes: input.durationMinutes,
        intensityMmPerHour: input.intensityMmPerHour
      });
    } else if (input.type === 'HEATWAVE') {
      await twinEngine.applyEnvironmentEvent({
        type: 'HEATWAVE',
        durationMinutes: input.durationMinutes,
        deltaC: input.deltaC
      });
    } else {
      await twinEngine.applyEnvironmentEvent({ type: 'CLEAR' });
    }
    return twinEngine.getSnapshot().environment;
  });
}
