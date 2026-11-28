import type { Request, Response } from 'express';
import { sendSuccess } from '../utils/apiResponse';
import { getWeather, triggerWeatherEvent } from '../services/weatherService';
import type { WeatherEventInput, WeatherQuery } from '../validators/weather.validators';

export async function weather(req: Request, res: Response): Promise<void> {
  sendSuccess(res, await getWeather(req.query as unknown as WeatherQuery), 'Weather retrieved.');
}

export async function weatherEvent(req: Request, res: Response): Promise<void> {
  sendSuccess(res, await triggerWeatherEvent(req.body as WeatherEventInput), 'Weather event applied.');
}
