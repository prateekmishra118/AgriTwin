import { Router } from 'express';
import { act, estimate, overview } from '../controllers/irrigation.controller';
import { writeLimiter } from '../middleware/rateLimiter';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { estimateQuerySchema, irrigationActionSchema } from '../validators/irrigation.validators';

const router = Router();

router.get('/', asyncHandler(overview));
router.get('/estimate', validate(estimateQuerySchema, 'query'), asyncHandler(estimate));
router.post('/', writeLimiter, validate(irrigationActionSchema), asyncHandler(act));

export default router;
