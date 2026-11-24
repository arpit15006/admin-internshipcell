import { Router } from 'express';
import {
  createUserSchema,
  paramsWithId,
  resetPasswordSchema,
  updateUserSchema,
  userQuerySchema,
  userStatusActionSchema,
  bulkImportSchema,
  bulkStatusSchema,
} from '@admin/shared';
import * as ctrl from '../controllers/userController';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();
router.get('/', validate(userQuerySchema, 'query'), asyncHandler(ctrl.list));
router.get('/roster-search', asyncHandler(ctrl.rosterSearch));
router.post('/bulk-import', validate(bulkImportSchema), asyncHandler(ctrl.bulkImport));
router.post('/bulk-status', validate(bulkStatusSchema), asyncHandler(ctrl.bulkStatus));
router.post('/', validate(createUserSchema), asyncHandler(ctrl.create));
router.get('/:id', validate(paramsWithId, 'params'), asyncHandler(ctrl.getOne));
router.patch('/:id', validate(paramsWithId, 'params'), validate(updateUserSchema), asyncHandler(ctrl.update));
router.delete('/:id', validate(paramsWithId, 'params'), asyncHandler(ctrl.remove));
// Permanent delete (any role but admin): the user and everything only they own.
router.delete('/:id/permanent', validate(paramsWithId, 'params'), asyncHandler(ctrl.purge));
router.post('/:id/status', validate(paramsWithId, 'params'), validate(userStatusActionSchema), asyncHandler(ctrl.setStatus));
router.post('/:id/reset-password', validate(paramsWithId, 'params'), validate(resetPasswordSchema), asyncHandler(ctrl.resetPassword));
router.post('/:id/impersonate', validate(paramsWithId, 'params'), asyncHandler(ctrl.impersonate));
router.post('/:id/force-logout', validate(paramsWithId, 'params'), asyncHandler(ctrl.forceLogout));
export default router;
