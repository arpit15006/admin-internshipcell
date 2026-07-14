import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { roster } from '../controllers/rosterController';

export const studentRouter = Router();
studentRouter.get('/', asyncHandler(roster.students));

export const internshipRouter = Router();
internshipRouter.get('/', asyncHandler(roster.internships));
