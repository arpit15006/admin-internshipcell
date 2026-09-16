import type { Request, Response } from 'express';
import { InstituteModel } from '../db/models';
import { ok } from '../utils/http';

/**
 * GET /api/institutes — read-only list of the Admin-owned `institutes` master
 * data (institute code → academic departments). Drives the cascading
 * Institute → Department pickers. Email aliases are NOT exposed: they are
 * internal routing addresses, and nothing in the UI needs them.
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
