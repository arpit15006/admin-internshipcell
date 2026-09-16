import type {
  CreateInstituteDepartmentInput,
  CreateInstituteInput,
  UpdateInstituteDepartmentInput,
  UpdateInstituteInput,
} from '@admin/shared';
import { InstituteModel, StudentModel, type InstituteDoc } from '../db/models';
import { ConflictError, NotFoundError, ValidationError } from '../utils/errors';
import { makeId, nowIso } from '../utils/ids';
import { recordAudit } from './auditService';
import type { ActorContext } from './context';

/**
 * Institute master data (the academic side: institutes → academic departments).
 *
 * Students store their institute as a CODE string and their department as a
 * NAME string — there is no foreign key. So a delete or a code rename cannot be
 * undone by the database: it would leave existing students pointing at a value
 * the master list no longer contains. Every destructive operation here is
 * therefore blocked while any student is attached, and the error says how many.
 *
 * Email aliases are optional at every level. The University supplies them
 * gradually, and a group with no alias is skipped when an advertisement is
 * broadcast rather than being redirected to some catch-all address.
 */

export interface InstituteView {
  id: string;
  code: string;
  emailAlias: string;
  studentCount: number;
  departments: Array<{ name: string; emailAlias: string; studentCount: number }>;
}

/** How many students sit on each (institute code, department name) pair. */
async function studentCounts(): Promise<{
  byInstitute: Map<string, number>;
  byPair: Map<string, number>;
}> {
  const rows = await StudentModel.find({}, { institute: 1, department: 1 }).lean();
  const byInstitute = new Map<string, number>();
  const byPair = new Map<string, number>();
  for (const r of rows) {
    const code = String((r as { institute?: unknown }).institute ?? '').trim();
    const dept = String((r as { department?: unknown }).department ?? '').trim();
    if (code) byInstitute.set(code, (byInstitute.get(code) ?? 0) + 1);
    if (code && dept) {
      const key = `${code}::${dept.toLowerCase()}`;
      byPair.set(key, (byPair.get(key) ?? 0) + 1);
    }
  }
  return { byInstitute, byPair };
}

export async function listInstitutes(): Promise<InstituteView[]> {
  const [docs, counts] = await Promise.all([InstituteModel.find().lean(), studentCounts()]);
  return docs
    .map((i) => {
      const code = String(i.code);
      return {
        id: String(i.id),
        code,
        emailAlias: String(i.emailAlias ?? ''),
        studentCount: counts.byInstitute.get(code) ?? 0,
        departments: (i.departments ?? [])
          .map((d) => ({
            name: String(d?.name ?? '').trim(),
            emailAlias: String(d?.emailAlias ?? ''),
            studentCount: counts.byPair.get(`${code}::${String(d?.name ?? '').trim().toLowerCase()}`) ?? 0,
          }))
          .filter((d) => d.name)
          .sort((a, b) => a.name.localeCompare(b.name)),
      };
    })
    .sort((a, b) => a.code.localeCompare(b.code));
}

async function findOr404(id: string): Promise<InstituteDoc> {
  const doc = await InstituteModel.findOne({ id }).lean();
  if (!doc) throw new NotFoundError('Institute');
  return doc as InstituteDoc;
}

export async function createInstitute(actor: ActorContext, input: CreateInstituteInput) {
  const code = input.code.trim();
  const clash = await InstituteModel.findOne({ code }).lean();
  if (clash) throw new ConflictError(`An institute with the code "${code}" already exists`);

  const ts = nowIso();
  const doc = {
    id: makeId('inst'),
    code,
    emailAlias: (input.emailAlias ?? '').trim(),
    departments: [] as Array<{ name: string; emailAlias: string }>,
    createdAt: ts,
    updatedAt: ts,
  };
  await InstituteModel.create(doc);
  await recordAudit({
    actor, action: 'INSTITUTE_CREATED', entity: 'institute', entityId: doc.id, newValue: { code },
  });
  return doc;
}

export async function updateInstitute(actor: ActorContext, id: string, input: UpdateInstituteInput) {
  const existing = await findOr404(id);
  const set: Record<string, unknown> = { updatedAt: nowIso() };

  if (input.code !== undefined && input.code.trim() !== existing.code) {
    // A code rename orphans every student carrying the old one, and nothing in
    // the database would repair it.
    const { byInstitute } = await studentCounts();
    const attached = byInstitute.get(existing.code) ?? 0;
    if (attached > 0) {
      throw new ConflictError(
        `"${existing.code}" cannot be renamed: ${attached} student${attached === 1 ? '' : 's'} ` +
          'already registered under it would be left pointing at a code that no longer exists.',
      );
    }
    const clash = await InstituteModel.findOne({ code: input.code.trim(), id: { $ne: id } }).lean();
    if (clash) throw new ConflictError(`An institute with the code "${input.code.trim()}" already exists`);
    set.code = input.code.trim();
  }
  if (input.emailAlias !== undefined) set.emailAlias = input.emailAlias.trim();

  await InstituteModel.updateOne({ id }, { $set: set });
  await recordAudit({
    actor, action: 'INSTITUTE_UPDATED', entity: 'institute', entityId: id,
    previousValue: { code: existing.code, emailAlias: existing.emailAlias ?? '' },
    newValue: set,
  });
}

export async function deleteInstitute(actor: ActorContext, id: string) {
  const existing = await findOr404(id);
  const { byInstitute } = await studentCounts();
  const attached = byInstitute.get(existing.code) ?? 0;
  if (attached > 0) {
    throw new ConflictError(
      `"${existing.code}" cannot be deleted: ${attached} student${attached === 1 ? ' is' : 's are'} ` +
        'registered under it.',
    );
  }
  await InstituteModel.deleteOne({ id });
  await recordAudit({
    actor, action: 'INSTITUTE_DELETED', entity: 'institute', entityId: id,
    previousValue: { code: existing.code, departments: existing.departments?.length ?? 0 },
  });
}

/** Case-insensitive lookup of a department within an institute. */
function indexOfDepartment(doc: InstituteDoc, name: string): number {
  const target = name.trim().toLowerCase();
  return (doc.departments ?? []).findIndex((d) => String(d?.name ?? '').trim().toLowerCase() === target);
}

export async function addDepartment(actor: ActorContext, id: string, input: CreateInstituteDepartmentInput) {
  const doc = await findOr404(id);
  if (indexOfDepartment(doc, input.name) >= 0) {
    throw new ConflictError(`"${doc.code}" already has a department named "${input.name.trim()}"`);
  }
  await InstituteModel.updateOne(
    { id },
    {
      $push: { departments: { name: input.name.trim(), emailAlias: (input.emailAlias ?? '').trim() } },
      $set: { updatedAt: nowIso() },
    },
  );
  await recordAudit({
    actor, action: 'INSTITUTE_DEPARTMENT_ADDED', entity: 'institute', entityId: id,
    newValue: { institute: doc.code, department: input.name.trim() },
  });
}

export async function updateDepartment(
  actor: ActorContext,
  id: string,
  name: string,
  input: UpdateInstituteDepartmentInput,
) {
  const doc = await findOr404(id);
  const idx = indexOfDepartment(doc, name);
  if (idx < 0) throw new NotFoundError('Department');
  const current = doc.departments[idx];

  if (input.name !== undefined && input.name.trim().toLowerCase() !== current.name.trim().toLowerCase()) {
    const { byPair } = await studentCounts();
    const attached = byPair.get(`${doc.code}::${current.name.trim().toLowerCase()}`) ?? 0;
    if (attached > 0) {
      throw new ConflictError(
        `"${current.name}" cannot be renamed: ${attached} student${attached === 1 ? '' : 's'} ` +
          'in this institute are registered under it.',
      );
    }
    if (indexOfDepartment(doc, input.name) >= 0) {
      throw new ConflictError(`"${doc.code}" already has a department named "${input.name.trim()}"`);
    }
  }

  const next = {
    name: (input.name ?? current.name).trim(),
    emailAlias: (input.emailAlias ?? current.emailAlias ?? '').trim(),
  };
  await InstituteModel.updateOne(
    { id },
    { $set: { [`departments.${idx}`]: next, updatedAt: nowIso() } },
  );
  await recordAudit({
    actor, action: 'INSTITUTE_DEPARTMENT_UPDATED', entity: 'institute', entityId: id,
    previousValue: { institute: doc.code, ...current },
    newValue: { institute: doc.code, ...next },
  });
}

export async function deleteDepartment(actor: ActorContext, id: string, name: string) {
  const doc = await findOr404(id);
  const idx = indexOfDepartment(doc, name);
  if (idx < 0) throw new NotFoundError('Department');
  const current = doc.departments[idx];

  const { byPair } = await studentCounts();
  const attached = byPair.get(`${doc.code}::${current.name.trim().toLowerCase()}`) ?? 0;
  if (attached > 0) {
    throw new ConflictError(
      `"${current.name}" cannot be deleted: ${attached} student${attached === 1 ? ' is' : 's are'} ` +
        'registered under it.',
    );
  }

  await InstituteModel.updateOne(
    { id },
    { $pull: { departments: { name: current.name } }, $set: { updatedAt: nowIso() } },
  );
  await recordAudit({
    actor, action: 'INSTITUTE_DEPARTMENT_DELETED', entity: 'institute', entityId: id,
    previousValue: { institute: doc.code, ...current },
  });
}

/** Guard against a validation gap: an alias must never silently be an object. */
export function assertAliasShape(v: unknown): void {
  if (v !== undefined && typeof v !== 'string') {
    throw new ValidationError('Email alias must be text');
  }
}
