import { Router } from 'express';
import { acknowledge, detail, list, resolve } from '../controllers/alert.controller';
import { writeLimiter } from '../middleware/rateLimiter';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { alertListQuerySchema } from '../validators/alert.validators';
import { idParamsSchema } from '../validators/common';

const router = Router();

router.get('/', validate(alertListQuerySchema, 'query'), asyncHandler(list));
router.get('/:id', validate(idParamsSchema, 'params'), asyncHandler(detail));
router.post('/:id/acknowledge', writeLimiter, validate(idParamsSchema, 'params'), asyncHandler(acknowledge));
router.post('/:id/resolve', writeLimiter, validate(idParamsSchema, 'params'), asyncHandler(resolve));

export default router;
