import type { Request, Response } from 'express';
import type {
  CellQuery,
  CreateCellInput,
  CreateDepartmentInput,
  DepartmentQuery,
  UpdateCellInput,
  UpdateDepartmentInput,
} from '@admin/shared';
import * as dept from '../services/departmentService';
import * as cell from '../services/cellService';
import { actorFrom } from '../middleware/auth';
import { validatedQuery } from '../middleware/validate';
import { created, ok } from '../utils/http';

// --- Departments -------------------------------------------------------------
export const departments = {
  list: async (req: Request, res: Response) =>
    ok(res, await dept.listDepartments(validatedQuery<DepartmentQuery>(req))),
  getOne: async (req: Request, res: Response) => ok(res, await dept.getDepartment(req.params.id)),
  create: async (req: Request, res: Response) =>
    created(res, await dept.createDepartment(actorFrom(req), req.body as CreateDepartmentInput), 'Department created'),
  update: async (req: Request, res: Response) =>
    ok(res, await dept.updateDepartment(actorFrom(req), req.params.id, req.body as UpdateDepartmentInput), 'Department updated'),
  archive: async (req: Request, res: Response) =>
    ok(res, await dept.archiveDepartment(actorFrom(req), req.params.id), 'Department archived'),
  remove: async (req: Request, res: Response) => {
    await dept.deleteDepartment(actorFrom(req), req.params.id);
    return ok(res, { deleted: true }, 'Department deleted');
  },
};

// --- Cells -------------------------------------------------------------------
export const cells = {
  list: async (req: Request, res: Response) => ok(res, await cell.listCells(validatedQuery<CellQuery>(req))),
  getOne: async (req: Request, res: Response) => ok(res, await cell.getCell(req.params.id)),
  create: async (req: Request, res: Response) =>
    created(res, await cell.createCell(actorFrom(req), req.body as CreateCellInput), 'Cell created'),
  update: async (req: Request, res: Response) =>
    ok(res, await cell.updateCell(actorFrom(req), req.params.id, req.body as UpdateCellInput), 'Cell updated'),
  archive: async (req: Request, res: Response) =>
    ok(res, await cell.archiveCell(actorFrom(req), req.params.id), 'Cell archived'),
  remove: async (req: Request, res: Response) => {
    await cell.deleteCell(actorFrom(req), req.params.id);
    return ok(res, { deleted: true }, 'Cell deleted');
  },
};
