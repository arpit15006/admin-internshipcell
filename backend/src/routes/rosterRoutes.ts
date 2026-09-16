import { Router } from 'express';
import {
  paramsWithId,
  updateStudentEnrollmentSchema,
  updateStudentOriginSchema,
} from '@admin/shared';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { roster } from '../controllers/rosterController';

export const studentRouter = Router();
studentRouter.get('/', asyncHandler(roster.students));
// One student's full picture: their record, every application they have made,
// and their training if one exists.
studentRouter.get('/:id', validate(paramsWithId, 'params'), asyncHandler(roster.studentDetail));
// The single write this portal makes into the Student-Portal-owned `students`
// collection — see services/studentService.ts for the ownership rationale.
studentRouter.patch(
  '/:id',
  validate(paramsWithId, 'params'),
  validate(updateStudentOriginSchema),
  asyncHandler(roster.updateOrigin),
);

// Correct or release a claimed enrollment number. Without this the number is
// unreclaimable: signup asserts it, nothing validates it against a roster, and
// deleting the user leaves the students document and its claim behind.
studentRouter.patch(
  '/:id/enrollment',
  validate(paramsWithId, 'params'),
  validate(updateStudentEnrollmentSchema),
  asyncHandler(roster.updateEnrollment),
);

export const internshipRouter = Router();
internshipRouter.get('/', asyncHandler(roster.internships));
