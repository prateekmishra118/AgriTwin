import { Router } from 'express';
import { apply, context, create, detail, list, run } from '../controllers/simulation.controller';
import { writeLimiter } from '../middleware/rateLimiter';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { idParamsSchema } from '../validators/common';
import {
  simulationApplySchema,
  simulationContextQuerySchema,
  simulationCreateSchema,
  simulationListQuerySchema
} from '../validators/simulation.validators';

const router = Router();

router.get('/context', validate(simulationContextQuerySchema, 'query'), asyncHandler(context));
router.get('/', validate(simulationListQuerySchema, 'query'), asyncHandler(list));
router.post('/', writeLimiter, validate(simulationCreateSchema), asyncHandler(create));
router.get('/:id', validate(idParamsSchema, 'params'), asyncHandler(detail));
router.post('/:id/run', writeLimiter, validate(idParamsSchema, 'params'), asyncHandler(run));
router.post(
  '/:id/apply',
  writeLimiter,
  validate(idParamsSchema, 'params'),
  validate(simulationApplySchema),
  asyncHandler(apply)
);

export default router;
