import { Router } from 'express';
import { fault, initialize, pause, reset, speed, start, status } from '../controllers/simulator.controller';
import { writeLimiter } from '../middleware/rateLimiter';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { simulatorFaultSchema, simulatorSpeedSchema } from '../validators/simulator.validators';

const router = Router();

router.get('/status', asyncHandler(status));
router.post('/start', writeLimiter, asyncHandler(start));
router.post('/pause', writeLimiter, asyncHandler(pause));
router.post('/reset', writeLimiter, asyncHandler(reset));
router.post('/speed', writeLimiter, validate(simulatorSpeedSchema), asyncHandler(speed));
router.post('/fault', writeLimiter, validate(simulatorFaultSchema), asyncHandler(fault));
router.post('/initialize', writeLimiter, asyncHandler(initialize));

export default router;
