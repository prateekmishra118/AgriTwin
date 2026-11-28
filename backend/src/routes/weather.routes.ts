import { Router } from 'express';
import { weather, weatherEvent } from '../controllers/weather.controller';
import { writeLimiter } from '../middleware/rateLimiter';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { weatherEventSchema, weatherQuerySchema } from '../validators/weather.validators';

const router = Router();

router.get('/', validate(weatherQuerySchema, 'query'), asyncHandler(weather));
router.post('/events', writeLimiter, validate(weatherEventSchema), asyncHandler(weatherEvent));

export default router;
