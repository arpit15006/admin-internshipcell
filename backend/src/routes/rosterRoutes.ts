import { Router } from 'express';
import { paramsWithId, updateStudentOriginSchema } from '@admin/shared';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { roster } from '../controllers/rosterController';

export const studentRouter = Router();
studentRouter.get('/', asyncHandler(roster.students));
// The single write this portal makes into the Student-Portal-owned `students`
// collection — see services/studentService.ts for the ownership rationale.
studentRouter.patch(
  '/:id',
  validate(paramsWithId, 'params'),
  validate(updateStudentOriginSchema),
  asyncHandler(roster.updateOrigin),
);

export const internshipRouter = Router();
internshipRouter.get('/', asyncHandler(roster.internships));
