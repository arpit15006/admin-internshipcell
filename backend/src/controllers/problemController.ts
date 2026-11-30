import type { Request, Response } from 'express';
import type { IncidentInput, IncidentUpdate, ProblemQuery } from '@admin/shared';
import * as problems from '../services/problemService';
import { actorFrom } from '../middleware/auth';
import { validatedQuery } from '../middleware/validate';
import { ok } from '../utils/http';

export async function list(req: Request, res: Response) {
  return ok(res, await problems.listProblems(validatedQuery<ProblemQuery>(req)));
}
export async function summary(_req: Request, res: Response) {
  return ok(res, await problems.problemSummary());
}
export async function incidents(_req: Request, res: Response) {
  return ok(res, await problems.listIncidents());
}
export async function createIncident(req: Request, res: Response) {
  return ok(res, await problems.createIncident(actorFrom(req), req.body as IncidentInput), 'Incident added', 201);
}
export async function updateIncident(req: Request, res: Response) {
  return ok(res, await problems.updateIncident(actorFrom(req), req.params.id, req.body as IncidentUpdate), 'Incident updated');
}
export async function deleteIncident(req: Request, res: Response) {
  await problems.deleteIncident(actorFrom(req), req.params.id);
  return ok(res, null, 'Incident deleted');
}
