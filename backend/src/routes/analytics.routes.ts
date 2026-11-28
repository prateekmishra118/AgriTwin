import { Router } from 'express';
import { analytics } from '../controllers/analytics.controller';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { analyticsQuerySchema } from '../validators/analytics.validators';

const router = Router();
router.get('/', validate(analyticsQuerySchema, 'query'), asyncHandler(analytics));

export default router;
