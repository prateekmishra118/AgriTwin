import { Router } from 'express';
import { farm, plot, plots, twinState } from '../controllers/farm.controller';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { idParamsSchema } from '../validators/common';

export const farmRouter = Router();
farmRouter.get('/', asyncHandler(farm));

export const plotRouter = Router();
plotRouter.get('/', asyncHandler(plots));
plotRouter.get('/:id', validate(idParamsSchema, 'params'), asyncHandler(plot));

export const twinRouter = Router();
twinRouter.get('/state', asyncHandler(twinState));
