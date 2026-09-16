import type { Cell, CellQuery, CreateCellInput, UpdateCellInput, User } from '@admin/shared';
import { repos } from '../repositories';
import { makeId, nowIso } from '../utils/ids';
import { sanitizeText } from '../utils/sanitize';
import { NotFoundError, AppError } from '../utils/errors';
import { recordAudit } from './auditService';
import { notify } from './notificationService';
import type { ActorContext } from './context';
import { generatePassword, hashPassword } from '../utils/auth';

async function officerName(id?: string | null): Promise<string | null> {
  if (!id) return null;
  const u = await repos.users.findById(id);
  return u ? u.name : null;
}

export async function listCells(query: CellQuery) {
  return repos.cells.list(query);
}

export async function getCell(id: string): Promise<Cell> {
  const cell = await repos.cells.findById(id);
  if (!cell || cell.isDeleted) throw new NotFoundError('Cell');
  return cell;
}

export async function createCell(actor: ActorContext, input: CreateCellInput): Promise<Cell> {
  if (input.officerId) {
    const user = await repos.users.findById(input.officerId);
    if (!user || user.isDeleted || user.role !== 'internship_cell') {
      throw new AppError('Officer user not found or does not hold internship_cell role', 400);
    }
  }

  const ts = nowIso();
  const slug = input.name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const rand = Math.floor(1000 + Math.random() * 9000);
  const loginId = `cell_${slug || 'login'}_${rand}@icmp.local`;
  const loginPassword = generatePassword();

  const userDoc: User = {
    id: makeId('usr'),
    name: `${sanitizeText(input.name)} Coordinator`,
    email: loginId,
    // The cell's own login belongs to a COORDINATOR who signs into the
    // Coordinator (Respective Cell) Portal — not the internship_cell/TEC portal.
    role: 'coordinator',
    department: input.departments?.[0] || null,
    status: 'active',
    passwordHash: await hashPassword(loginPassword),
    lastLoginAt: null,
    isDeleted: false,
    deletedAt: null,
    createdAt: ts,
    updatedAt: ts,
  };
  const savedUser = await repos.users.create(userDoc);

  let finalOfficerId = input.officerId || null;
  let finalOfficerName = await officerName(input.officerId || null);

  if (!finalOfficerId) {
    finalOfficerId = savedUser.id;
    finalOfficerName = savedUser.name;
  }

  const doc: Cell = {
    id: makeId('cell'),
    name: sanitizeText(input.name),
    officerId: finalOfficerId,
    officerName: finalOfficerName,
    // The Coordinator Portal resolves a cell by coordinatorId → this is the
    // account that owns the generated login credentials above.
    coordinatorId: savedUser.id,
    departments: input.departments ?? [],
    status: input.status ?? 'active',
    description: sanitizeText(input.description ?? ''),
    isDeleted: false,
    deletedAt: null,
    createdAt: ts,
    updatedAt: ts,
    loginId,
    // The generated password is NEVER persisted — only its bcrypt hash lives on
    // the linked user account above. It is returned once, in this response, for
    // the admin to hand over; after that it is unrecoverable by design.
    loginPassword: undefined,
  };
  const saved = await repos.cells.create(doc);
  await recordAudit({ actor, action: 'CELL_CREATED', entity: 'cell', entityId: saved.id, newValue: saved });
  await notify({ title: 'Cell created', message: `${saved.name} was created.`, type: 'cell', entityId: saved.id, link: `/cells/${saved.id}` });
  return { ...saved, loginPassword };
}

export async function updateCell(actor: ActorContext, id: string, input: UpdateCellInput): Promise<Cell> {
  const existing = await getCell(id);
  const patch: Partial<Cell> = {};
  if (input.name !== undefined) patch.name = sanitizeText(input.name);
  if (input.status !== undefined) patch.status = input.status;
  if (input.departments !== undefined) patch.departments = input.departments;
  if (input.description !== undefined) patch.description = sanitizeText(input.description);
  if (input.officerId !== undefined) {
    if (input.officerId) {
      const user = await repos.users.findById(input.officerId);
      if (!user || user.isDeleted || user.role !== 'internship_cell') {
        throw new AppError('Officer user not found or does not hold internship_cell role', 400);
      }
    }
    patch.officerId = input.officerId || null;
    patch.officerName = await officerName(input.officerId || null);
  }
  const updated = await repos.cells.update(id, patch);
  if (!updated) throw new NotFoundError('Cell');
  await recordAudit({ actor, action: 'CELL_EDITED', entity: 'cell', entityId: id, previousValue: existing, newValue: updated });
  return updated;
}

export async function archiveCell(actor: ActorContext, id: string): Promise<Cell> {
  await getCell(id);
  const updated = await repos.cells.update(id, { status: 'archived' });
  if (!updated) throw new NotFoundError('Cell');
  await recordAudit({ actor, action: 'CELL_ARCHIVED', entity: 'cell', entityId: id, newValue: { status: 'archived' } });
  return updated;
}

export async function deleteCell(actor: ActorContext, id: string): Promise<void> {
  const existing = await getCell(id);
  await repos.cells.update(id, { isDeleted: true, deletedAt: nowIso() });
  await recordAudit({ actor, action: 'CELL_DELETED', entity: 'cell', entityId: id, previousValue: { isDeleted: false }, newValue: { isDeleted: true } });
  await notify({ title: 'Cell deleted', message: `${existing.name} was soft-deleted.`, type: 'cell', entityId: id });
}
