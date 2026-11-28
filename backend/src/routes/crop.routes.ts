import { Router } from 'express';
import { crops } from '../controllers/crop.controller';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();
router.get('/', asyncHandler(crops));

export default router;
