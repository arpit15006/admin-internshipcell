import { Router } from 'express';
import {
  cellQuerySchema,
  createCellSchema,
  createDepartmentSchema,
  departmentQuerySchema,
  paramsWithId,
  updateCellSchema,
  updateDepartmentSchema,
} from '@admin/shared';
import { cells, departments } from '../controllers/orgController';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';

export const departmentRouter = Router();
departmentRouter.get('/', validate(departmentQuerySchema, 'query'), asyncHandler(departments.list));
departmentRouter.post('/', validate(createDepartmentSchema), asyncHandler(departments.create));
departmentRouter.get('/:id', validate(paramsWithId, 'params'), asyncHandler(departments.getOne));
departmentRouter.patch('/:id', validate(paramsWithId, 'params'), validate(updateDepartmentSchema), asyncHandler(departments.update));
departmentRouter.post('/:id/archive', validate(paramsWithId, 'params'), asyncHandler(departments.archive));
departmentRouter.delete('/:id', validate(paramsWithId, 'params'), asyncHandler(departments.remove));

export const cellRouter = Router();
cellRouter.get('/', validate(cellQuerySchema, 'query'), asyncHandler(cells.list));
cellRouter.post('/', validate(createCellSchema), asyncHandler(cells.create));
cellRouter.get('/:id', validate(paramsWithId, 'params'), asyncHandler(cells.getOne));
cellRouter.patch('/:id', validate(paramsWithId, 'params'), validate(updateCellSchema), asyncHandler(cells.update));
cellRouter.post('/:id/archive', validate(paramsWithId, 'params'), asyncHandler(cells.archive));
cellRouter.delete('/:id', validate(paramsWithId, 'params'), asyncHandler(cells.remove));
