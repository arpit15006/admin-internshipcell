import { Router } from 'express';
import * as instituteController from '../controllers/instituteController';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();
// Read-only master data (institute → academic departments). Seeded by
// seedMaster.ts from the college sheet; there is no write path by design.
router.get('/', asyncHandler(instituteController.list));
export default router;
