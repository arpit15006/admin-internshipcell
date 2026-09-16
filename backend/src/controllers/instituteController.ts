import type { Request, Response } from 'express';
import type {
  CreateInstituteDepartmentInput,
  CreateInstituteInput,
  UpdateInstituteDepartmentInput,
  UpdateInstituteInput,
} from '@admin/shared';
import { InstituteModel } from '../db/models';
import * as svc from '../services/instituteService';
import { actorFrom } from '../middleware/auth';
import { ok } from '../utils/http';

/**
 * GET /api/institutes — the cascading Institute → Department picker.
 * Email aliases are deliberately NOT exposed here: this feeds dropdowns across
 * the app, and a routing address has no business travelling with them.
 */
export async function list(_req: Request, res: Response) {
  const rows = await InstituteModel.find().lean();
  const data = rows
    .filter((i) => i && i.code)
    .map((i) => ({
      code: String(i.code),
      departments: (i.departments ?? [])
        .map((d) => String(d?.name ?? '').trim())
        .filter(Boolean)
        .sort(),
    }))
    .sort((a, b) => a.code.localeCompare(b.code));
  return ok(res, data);
}

/** Management view: adds aliases and the student counts that gate deletion. */
export const institutes = {
  manage: async (_req: Request, res: Response) => ok(res, await svc.listInstitutes()),

  // Every mutation answers with the refreshed management list. That keeps one
  // shape across all of them and lets the client swap its cache in place
  // instead of firing a second round trip to re-read what it just changed.
  create: async (req: Request, res: Response) => {
    await svc.createInstitute(actorFrom(req), req.body as CreateInstituteInput);
    return ok(res, await svc.listInstitutes(), 'Institute added');
  },

  update: async (req: Request, res: Response) => {
    await svc.updateInstitute(actorFrom(req), req.params.id, req.body as UpdateInstituteInput);
    return ok(res, await svc.listInstitutes(), 'Institute updated');
  },

  remove: async (req: Request, res: Response) => {
    await svc.deleteInstitute(actorFrom(req), req.params.id);
    return ok(res, await svc.listInstitutes(), 'Institute deleted');
  },

  addDepartment: async (req: Request, res: Response) => {
    await svc.addDepartment(actorFrom(req), req.params.id, req.body as CreateInstituteDepartmentInput);
    return ok(res, await svc.listInstitutes(), 'Department added');
  },

  updateDepartment: async (req: Request, res: Response) => {
    await svc.updateDepartment(
      actorFrom(req),
      req.params.id,
      req.params.name,
      req.body as UpdateInstituteDepartmentInput,
    );
    return ok(res, await svc.listInstitutes(), 'Department updated');
  },

  removeDepartment: async (req: Request, res: Response) => {
    await svc.deleteDepartment(actorFrom(req), req.params.id, req.params.name);
    return ok(res, await svc.listInstitutes(), 'Department deleted');
  },
};
