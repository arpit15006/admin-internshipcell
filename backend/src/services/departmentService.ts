import type {
  CreateDepartmentInput,
  Department_,
  DepartmentQuery,
  UpdateDepartmentInput,
} from '@admin/shared';
import { repos } from '../repositories';
import { makeId, nowIso } from '../utils/ids';
import { sanitizeText } from '../utils/sanitize';
import { ConflictError, NotFoundError, AppError } from '../utils/errors';
import { recordAudit } from './auditService';
import { notify } from './notificationService';
import type { ActorContext } from './context';

async function coordinatorName(id?: string | null): Promise<string | null> {
  if (!id) return null;
  const u = await repos.users.findById(id);
  return u ? u.name : null;
}

async function userCountFor(name: string): Promise<number> {
  const users = await repos.users.all();
  return users.filter((u) => !u.isDeleted && u.department === name).length;
}

export async function listDepartments(query: DepartmentQuery) {
  return repos.departments.list(query);
}

export async function getDepartment(id: string): Promise<Department_> {
  const dept = await repos.departments.findById(id);
  if (!dept || dept.isDeleted) throw new NotFoundError('Department');
  return dept;
}

export async function createDepartment(actor: ActorContext, input: CreateDepartmentInput): Promise<Department_> {
  const all = await repos.departments.all();
  if (all.some((d) => !d.isDeleted && d.code.toUpperCase() === input.code.toUpperCase())) {
    throw new ConflictError('A department with this code already exists');
  }

  if (input.coordinatorId) {
    const user = await repos.users.findById(input.coordinatorId);
    if (!user || user.isDeleted || user.role !== 'coordinator') {
      throw new AppError('Coordinator user not found or does not hold coordinator role', 400);
    }
  }

  const ts = nowIso();
  const doc: Department_ = {
    id: makeId('dep'),
    name: sanitizeText(input.name),
    code: input.code.toUpperCase(),
    coordinatorId: input.coordinatorId ?? null,
    coordinatorName: await coordinatorName(input.coordinatorId),
    status: input.status ?? 'active',
    description: sanitizeText(input.description ?? ''),
    isDeleted: false,
    deletedAt: null,
    userCount: await userCountFor(sanitizeText(input.name)),
    createdAt: ts,
    updatedAt: ts,
  };
  const saved = await repos.departments.create(doc);
  await recordAudit({ actor, action: 'DEPARTMENT_CREATED', entity: 'department', entityId: saved.id, newValue: saved });
  await notify({ title: 'Department created', message: `${saved.name} (${saved.code}) was created.`, type: 'department', entityId: saved.id, link: '/departments' });
  return saved;
}

export async function updateDepartment(actor: ActorContext, id: string, input: UpdateDepartmentInput): Promise<Department_> {
  const existing = await getDepartment(id);
  const patch: Partial<Department_> = {};
  if (input.name !== undefined) patch.name = sanitizeText(input.name);
  if (input.code !== undefined) patch.code = input.code.toUpperCase();
  if (input.status !== undefined) patch.status = input.status;
  if (input.description !== undefined) patch.description = sanitizeText(input.description);
  if (input.coordinatorId !== undefined) {
    if (input.coordinatorId) {
      const user = await repos.users.findById(input.coordinatorId);
      if (!user || user.isDeleted || user.role !== 'coordinator') {
        throw new AppError('Coordinator user not found or does not hold coordinator role', 400);
      }
    }
    patch.coordinatorId = input.coordinatorId || null;
    patch.coordinatorName = await coordinatorName(input.coordinatorId || null);
  }
  const updated = await repos.departments.update(id, patch);
  if (!updated) throw new NotFoundError('Department');
  await recordAudit({ actor, action: 'DEPARTMENT_EDITED', entity: 'department', entityId: id, previousValue: existing, newValue: updated });
  return updated;
}

export async function archiveDepartment(actor: ActorContext, id: string): Promise<Department_> {
  await getDepartment(id);
  const updated = await repos.departments.update(id, { status: 'archived' });
  if (!updated) throw new NotFoundError('Department');
  await recordAudit({ actor, action: 'DEPARTMENT_ARCHIVED', entity: 'department', entityId: id, newValue: { status: 'archived' } });
  return updated;
}

export async function deleteDepartment(actor: ActorContext, id: string): Promise<void> {
  const existing = await getDepartment(id);
  await repos.departments.update(id, { isDeleted: true, deletedAt: nowIso() });
  await recordAudit({ actor, action: 'DEPARTMENT_DELETED', entity: 'department', entityId: id, previousValue: { isDeleted: false }, newValue: { isDeleted: true } });
  await notify({ title: 'Department deleted', message: `${existing.name} was soft-deleted.`, type: 'department', entityId: id });
}
