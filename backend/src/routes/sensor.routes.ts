import { Router } from 'express';
import { readings, sensors } from '../controllers/sensor.controller';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { readingsQuerySchema, sensorListQuerySchema } from '../validators/sensor.validators';

const router = Router();

router.get('/readings', validate(readingsQuerySchema, 'query'), asyncHandler(readings));
router.get('/', validate(sensorListQuerySchema, 'query'), asyncHandler(sensors));

export default router;
