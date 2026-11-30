import { Router } from 'express';
import { incidentInputSchema, incidentUpdateSchema, paramsWithId, problemQuerySchema } from '@admin/shared';
import * as ctrl from '../controllers/problemController';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';

/** Admin → Problem Log: problems written by every portal, and the incident history. */
export const problemRouter = Router();
problemRouter.get('/', validate(problemQuerySchema, 'query'), asyncHandler(ctrl.list));
problemRouter.get('/summary', asyncHandler(ctrl.summary));

export const incidentRouter = Router();
incidentRouter.get('/', asyncHandler(ctrl.incidents));
incidentRouter.post('/', validate(incidentInputSchema), asyncHandler(ctrl.createIncident));
incidentRouter.patch('/:id', validate(paramsWithId, 'params'), validate(incidentUpdateSchema), asyncHandler(ctrl.updateIncident));
incidentRouter.delete('/:id', validate(paramsWithId, 'params'), asyncHandler(ctrl.deleteIncident));
