import { Router } from 'express';
import { paginationQuery, paramsWithId } from '@admin/shared';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { advertisements } from '../controllers/advertisementController';

export const advertisementRouter = Router();

// Read-only, plus the two retiring actions. No create/edit/publish here: the
// TEC portal owns this collection and publishing fans out a mass email.
advertisementRouter.get('/', asyncHandler(advertisements.list));
advertisementRouter.get('/:id', validate(paramsWithId, 'params'), asyncHandler(advertisements.getOne));
advertisementRouter.get(
  '/:id/applicants',
  validate(paramsWithId, 'params'),
  validate(paginationQuery, 'query'),
  asyncHandler(advertisements.applicants),
);
advertisementRouter.post('/:id/close', validate(paramsWithId, 'params'), asyncHandler(advertisements.close));
advertisementRouter.post('/:id/archive', validate(paramsWithId, 'params'), asyncHandler(advertisements.archive));
