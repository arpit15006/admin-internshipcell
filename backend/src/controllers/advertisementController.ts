import type { Request, Response } from 'express';
import * as svc from '../services/advertisementService';
import { actorFrom } from '../middleware/auth';
import { ok } from '../utils/http';
import { validatedQuery } from '../middleware/validate';
import type { PaginationQuery } from '@admin/shared';

/**
 * Read-only oversight of TEC-owned advertisements, plus the two retiring
 * actions. Creating, editing and publishing stay with the owning portal.
 */
export const advertisements = {
  list: async (_req: Request, res: Response) => ok(res, await svc.listAdvertisements()),

  getOne: async (req: Request, res: Response) => ok(res, await svc.getAdvertisement(req.params.id)),

  // Paged separately from the detail: a popular advertisement draws hundreds
  // of applicants, and the detail endpoint runs on every page view.
  applicants: async (req: Request, res: Response) => {
    const q = validatedQuery<PaginationQuery>(req);
    return ok(res, await svc.listApplicants(req.params.id, q.page, q.limit));
  },

  close: async (req: Request, res: Response) =>
    ok(res, await svc.closeAdvertisement(actorFrom(req), req.params.id), 'Advertisement closed'),

  archive: async (req: Request, res: Response) =>
    ok(res, await svc.archiveAdvertisement(actorFrom(req), req.params.id), 'Advertisement archived'),
};
