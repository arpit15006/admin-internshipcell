import { Router } from 'express';
import {
  createInstituteDepartmentSchema,
  createInstituteSchema,
  instituteDepartmentParams,
  paramsWithId,
  updateInstituteDepartmentSchema,
  updateInstituteSchema,
} from '@admin/shared';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { institutes, list } from '../controllers/instituteController';

export const instituteRouter = Router();

// Picker feed — no aliases, no counts.
instituteRouter.get('/', asyncHandler(list));

// Management surface. Destructive operations are blocked by the service while
// any student is attached, because students reference these values as plain
// text and nothing in the database would repair an orphaned reference.
instituteRouter.get('/manage', asyncHandler(institutes.manage));
instituteRouter.post('/', validate(createInstituteSchema), asyncHandler(institutes.create));
instituteRouter.patch(
  '/:id',
  validate(paramsWithId, 'params'),
  validate(updateInstituteSchema),
  asyncHandler(institutes.update),
);
instituteRouter.delete('/:id', validate(paramsWithId, 'params'), asyncHandler(institutes.remove));

instituteRouter.post(
  '/:id/departments',
  validate(paramsWithId, 'params'),
  validate(createInstituteDepartmentSchema),
  asyncHandler(institutes.addDepartment),
);
instituteRouter.patch(
  '/:id/departments/:name',
  validate(instituteDepartmentParams, 'params'),
  validate(updateInstituteDepartmentSchema),
  asyncHandler(institutes.updateDepartment),
);
instituteRouter.delete(
  '/:id/departments/:name',
  validate(instituteDepartmentParams, 'params'),
  asyncHandler(institutes.removeDepartment),
);
