import type {
  CreateUserInput,
  ResetPasswordInput,
  SafeUser,
  UpdateUserInput,
  User,
  UserQuery,
  BulkImportItem,
  BulkStatusInput,
} from '@admin/shared';
import { repos } from '../repositories';
import { logger } from '../config/logger';
import { StudentModel } from '../db/models';
import { generatePassword, hashPassword, toSafeUser } from '../utils/auth';
import { makeId, nowIso } from '../utils/ids';
import { sanitizeText } from '../utils/sanitize';
import { ConflictError, NotFoundError, ValidationError } from '../utils/errors';
import { validatePasswordPolicy } from '../utils/passwordPolicy';
import { canonicalDept } from '../db/departmentAliases';
import { recordAudit } from './auditService';
import { recordSecurityEvent } from './securityService';
import { notify } from './notificationService';
import { sendTemplateEmail } from '../email/mailer';
import { env } from '../config/env';
import type { ActorContext } from './context';

export async function listUsers(query: UserQuery) {
  const result = await repos.users.list(query);
  return { ...result, items: await enrichStudents(result.items.map(toSafeUser)) };
}

export async function getUser(id: string): Promise<SafeUser> {
  const user = await repos.users.findById(id);
  if (!user || user.isDeleted) throw new NotFoundError('User');
  return enrichStudent(toSafeUser(user));
}

/**
 * List-sized version of `enrichStudent`: one query for the whole page instead
 * of one per row. Same rule — a value already on the `users` document wins, so
 * this only ever fills a blank.
 */
async function enrichStudents(rows: SafeUser[]): Promise<SafeUser[]> {
  const students = rows.filter((u) => u.role === 'student');
  if (!students.length) return rows;

  const profiles = (await StudentModel.find({
    $or: [
      { id: { $in: students.map((u) => u.studentId).filter(Boolean) } },
      { userId: { $in: students.map((u) => u.id) } },
    ],
  }).lean()) as Array<Record<string, unknown>>;

  // Index by both keys, because which one links the pair depends on which
  // portal wrote the row.
  const byKey = new Map<string, Record<string, unknown>>();
  for (const p of profiles) {
    for (const k of [p.id, p.userId]) {
      if (typeof k === 'string' && k) byKey.set(k, p);
    }
  }

  return rows.map((u) => {
    if (u.role !== 'student') return u;
    const p = (u.studentId && byKey.get(u.studentId)) || byKey.get(u.id);
    return p ? merged(u, p) : u;
  });
}

/** Overlay a student profile onto the account row without overwriting it. */
function merged(safe: SafeUser, student: Record<string, unknown>): SafeUser {
  return {
    ...safe,
    department: (safe.department || (student.department as string) || null) as SafeUser['department'],
    phone: safe.phone || (student.contactNumber as string) || (student.phone as string) || '',
  };
}

// Students self-register: their department, institute and phone live on the
// `students` collection, not on the `users` document. Fill those in for
// student-role users so the admin detail view shows them.
async function enrichStudent(safe: SafeUser): Promise<SafeUser> {
  if (safe.role !== 'student') return safe;
  const student = (await StudentModel.findOne({
    $or: [{ id: safe.studentId }, { userId: safe.id }],
  }).lean()) as Record<string, unknown> | null;
  if (!student) return safe;
  return merged(safe, student);
}

/**
 * Sign-in URL to put in credential emails. Each portal authenticates a single
 * role, so sending everyone to the Admin portal would hand coordinators and
 * officers a link that always rejects them.
 */
function loginUrlForRole(role: string): string {
  return env.portalUrls[role] ?? env.frontendOrigin;
}

export async function createUser(
  actor: ActorContext,
  input: CreateUserInput,
): Promise<{ user: SafeUser; tempPassword?: string }> {
  // Students self-register in the Student Portal, which also creates the linked
  // `students` document. An admin-created student-role user would have no
  // enrollment number, institute or department — so reject it here, not only in
  // the UI's role dropdown.
  if (input.role === 'student') {
    throw new ValidationError('Students cannot be created here — they self-register in the Student Portal.');
  }

  const existing = await repos.users.findByEmail(input.email);
  if (existing && !existing.isDeleted) throw new ConflictError('A user with this email already exists');

  // Department Coordinator: must be tied to exactly one administrative
  // department that does not already have a coordinator (1 dept = 1 coordinator).
  let coordDept: Awaited<ReturnType<typeof repos.departments.findById>> = null;
  if (input.role === 'coordinator') {
    if (!input.department) throw new ConflictError('Select the department this coordinator will manage');
    const all = await repos.departments.all();
    coordDept = all.find((d) => d.name === input.department && !d.isDeleted) ?? null;
    if (!coordDept) throw new NotFoundError('Department');
    if (coordDept.coordinatorId) throw new ConflictError(`${coordDept.name} already has a coordinator`);
  }

  const tempPassword = input.password ?? generatePassword();

  // Enforce password policy only when the caller provided an explicit password.
  // Generated passwords already meet the minimum bar (see generatePassword()).
  if (input.password) {
    const settings = await repos.settings.get();
    validatePasswordPolicy(input.password, settings);
  }

  const ts = nowIso();
  const doc: User = {
    id: makeId('usr'),
    name: sanitizeText(input.name),
    email: input.email.toLowerCase(),
    role: input.role,
    department: input.department ?? null,
    phone: input.phone ?? '',
    status: input.status ?? 'active',
    passwordHash: await hashPassword(tempPassword),
    lastLoginAt: null,
    isDeleted: false,
    deletedAt: null,
    createdAt: ts,
    updatedAt: ts,
  };
  const saved = await repos.users.create(doc);

  // Claim the department for this coordinator (1:1 link).
  if (coordDept) {
    await repos.departments.update(coordDept.id, { coordinatorId: saved.id, coordinatorName: saved.name });
  }

  await recordAudit({ actor, action: 'USER_CREATED', entity: 'user', entityId: saved.id, newValue: toSafeUser(saved) });
  await notify({
    title: 'User created',
    message: `${saved.name} (${saved.role}) was added.`,
    type: 'user',
    entityId: saved.id,
    link: `/users/${saved.id}`,
  });

  // Best-effort welcome email with sign-in credentials. Fire-and-forget: a
  // delivery failure is logged inside the mailer, never blocks user creation.
  void sendTemplateEmail({
    to: saved.email,
    toName: saved.name,
    template: 'account_created',
    data: {
      name: saved.name,
      email: saved.email,
      tempPassword,
      loginUrl: loginUrlForRole(saved.role),
    },
    actor: { userId: actor.userId, userName: actor.userName },
  });

  // Surface the generated password once so the admin can share it.
  return { user: toSafeUser(saved), tempPassword: input.password ? undefined : tempPassword };
}

/**
 * Admin accounts that can sign in here, not counting the hidden break-glass
 * account (which is for emergencies and handed to the university).
 */
async function activeAdminIds(): Promise<string[]> {
  const all = await repos.users.all();
  return all
    .filter(
      (u) =>
        u.role === 'admin' &&
        !u.isDeleted &&
        u.status === 'active' &&
        (u as { isBreakGlass?: boolean }).isBreakGlass !== true,
    )
    .map((u) => u.id);
}

/**
 * Refuse a change that would take an admin out of the portal when it is the
 * caller's own account, or when it would leave no other active admin. Before
 * this an admin could delete or suspend themselves, or the last admin, and
 * lock everyone out until the break-glass account was used.
 * `ids` are the accounts losing admin access (delete, suspend, role change).
 */
async function guardAdminAccess(actor: ActorContext, ids: string[], verb: string): Promise<void> {
  if (ids.length === 0) return;
  const users = await Promise.all(ids.map((id) => repos.users.findById(id)));
  const admins = users.filter((u) => u && !u.isDeleted && u.role === 'admin');
  if (admins.length === 0) return;
  if (admins.some((u) => u!.id === actor.userId)) {
    throw new ValidationError(`You cannot ${verb} your own account. Ask another administrator.`);
  }
  const losing = new Set(admins.map((u) => u!.id));
  const remaining = (await activeAdminIds()).filter((id) => !losing.has(id));
  if (remaining.length === 0) {
    throw new ValidationError(`Cannot ${verb} the last active administrator. Create or activate another admin first.`);
  }
}

export async function updateUser(actor: ActorContext, id: string, input: UpdateUserInput): Promise<SafeUser> {
  const existing = await repos.users.findById(id);
  if (!existing || existing.isDeleted) throw new NotFoundError('User');
  if (existing.role === 'admin') {
    if (input.role && input.role !== 'admin') await guardAdminAccess(actor, [id], 'change the role of');
    if (input.status === 'suspended') await guardAdminAccess(actor, [id], 'suspend');
  }

  // A student's phone and department belong to their `students` profile; the
  // list and detail views only borrow them for display. Accepting them here
  // would copy the value onto the users document, where nothing would keep the
  // two in step — so drop them regardless of what the caller sent. The UI
  // already greys the fields out; this is what makes it true for any caller.
  if (existing.role === 'student') {
    input = { ...input, phone: undefined, department: undefined };
  }

  if (input.email && input.email.toLowerCase() !== existing.email) {
    const clash = await repos.users.findByEmail(input.email);
    if (clash && clash.id !== id && !clash.isDeleted) throw new ConflictError('A user with this email already exists');
  }

  // Coordinator ↔ department 1:1 link maintenance.
  const wasCoordinator = existing.role === 'coordinator';
  const willBeCoordinator = (input.role ?? existing.role) === 'coordinator';
  const newDeptName = input.department !== undefined ? input.department : existing.department;
  if (willBeCoordinator && newDeptName !== existing.department) {
    const all = await repos.departments.all();
    const target = all.find((d) => d.name === newDeptName && !d.isDeleted) ?? null;
    if (!target) throw new NotFoundError('Department');
    if (target.coordinatorId && target.coordinatorId !== id) {
      throw new ConflictError(`${target.name} already has a coordinator`);
    }
    // release the old department, claim the new one
    const old = all.find((d) => d.coordinatorId === id);
    if (old) await repos.departments.update(old.id, { coordinatorId: null, coordinatorName: null });
    await repos.departments.update(target.id, { coordinatorId: id, coordinatorName: sanitizeText(input.name ?? existing.name) });
  } else if (wasCoordinator && !willBeCoordinator) {
    // no longer a coordinator — release their department
    const all = await repos.departments.all();
    const old = all.find((d) => d.coordinatorId === id);
    if (old) await repos.departments.update(old.id, { coordinatorId: null, coordinatorName: null });
  } else if (willBeCoordinator && input.name) {
    // keep the display snapshot in sync on rename
    const all = await repos.departments.all();
    const own = all.find((d) => d.coordinatorId === id);
    if (own) await repos.departments.update(own.id, { coordinatorName: sanitizeText(input.name) });
  }

  const patch: Partial<User> = { ...input };
  if (input.name) patch.name = sanitizeText(input.name);
  const updated = await repos.users.update(id, patch);
  if (!updated) throw new NotFoundError('User');

  await recordAudit({ actor, action: 'USER_EDITED', entity: 'user', entityId: id, previousValue: toSafeUser(existing), newValue: toSafeUser(updated) });

  if (input.role && input.role !== existing.role) {
    await recordAudit({ actor, action: 'USER_ROLE_CHANGED', entity: 'user', entityId: id, previousValue: { role: existing.role }, newValue: { role: input.role } });
    await recordSecurityEvent({
      type: 'ROLE_CHANGED',
      userId: id,
      userName: updated.name,
      ip: actor.ip,
      severity: 'high',
      message: `${actor.userName} changed ${updated.name}'s role from ${existing.role} to ${input.role}.`,
    });
  }
  return toSafeUser(updated);
}

export async function setUserStatus(actor: ActorContext, id: string, status: 'active' | 'suspended'): Promise<SafeUser> {
  const existing = await repos.users.findById(id);
  if (!existing || existing.isDeleted) throw new NotFoundError('User');
  if (status === 'suspended') await guardAdminAccess(actor, [id], 'suspend');
  const updated = await repos.users.update(id, { status });
  if (!updated) throw new NotFoundError('User');

  if (status === 'suspended') {
    await repos.sessions.revokeForUser(id); // force logout on suspend
    await recordAudit({ actor, action: 'USER_SUSPENDED', entity: 'user', entityId: id, newValue: { status } });
    await recordSecurityEvent({
      type: 'USER_SUSPENDED',
      userId: id,
      userName: updated.name,
      ip: actor.ip,
      severity: 'medium',
      message: `${actor.userName} suspended ${updated.name}.`,
    });
    await notify({ title: 'User suspended', message: `${updated.name} was suspended.`, type: 'user', entityId: id, link: `/users/${id}` });
  } else {
    // Reactivating a user — clear any lingering lockout state
    await repos.users.update(id, { failedLoginAttempts: 0, lockoutUntil: null, updatedAt: nowIso() });
    await recordAudit({ actor, action: 'USER_ACTIVATED', entity: 'user', entityId: id, newValue: { status } });
    await notify({ title: 'User activated', message: `${updated.name} was activated.`, type: 'user', entityId: id, link: `/users/${id}` });
  }
  return toSafeUser(updated);
}

export async function resetUserPassword(
  actor: ActorContext,
  id: string,
  input: ResetPasswordInput,
): Promise<{ tempPassword?: string }> {
  const existing = await repos.users.findById(id);
  if (!existing || existing.isDeleted) throw new NotFoundError('User');
  const tempPassword = input.newPassword ?? generatePassword();

  // Enforce policy only when an explicit password is supplied
  if (input.newPassword) {
    const settings = await repos.settings.get();
    validatePasswordPolicy(input.newPassword, settings);
  }

  await repos.users.update(id, {
    passwordHash: await hashPassword(tempPassword),
    // Reset lockout state so the user can sign in after receiving the new password
    failedLoginAttempts: 0,
    lockoutUntil: null,
    updatedAt: nowIso(),
  });
  await repos.sessions.revokeForUser(id); // invalidate sessions

  await recordAudit({ actor, action: 'USER_PASSWORD_RESET', entity: 'user', entityId: id, newValue: { reset: true } });
  await recordSecurityEvent({
    type: 'PASSWORD_RESET',
    userId: id,
    userName: existing.name,
    ip: actor.ip,
    severity: 'medium',
    message: `${actor.userName} reset the password for ${existing.name}.`,
  });

  // Best-effort password-reset email with the new temporary credentials.
  // Fire-and-forget: never blocks or throws (mailer swallows delivery errors).
  void sendTemplateEmail({
    to: existing.email,
    toName: existing.name,
    template: 'password_reset',
    data: {
      name: existing.name,
      email: existing.email,
      tempPassword,
      loginUrl: loginUrlForRole(existing.role),
    },
    actor: { userId: actor.userId, userName: actor.userName },
  });

  return { tempPassword: input.newPassword ? undefined : tempPassword };
}

export async function deleteUser(actor: ActorContext, id: string): Promise<void> {
  const existing = await repos.users.findById(id);
  if (!existing || existing.isDeleted) throw new NotFoundError('User');
  await guardAdminAccess(actor, [id], 'delete');
  await repos.users.update(id, { isDeleted: true, deletedAt: nowIso(), status: 'suspended' });
  await repos.sessions.revokeForUser(id);

  // Deleting a student must FREE THEIR ENROLLMENT NUMBER, or they can never
  // register again: signup refuses a number that is already claimed, and the
  // claim lives on the students row, which a soft delete of the user does not
  // touch. Releasing it is the same mechanism as the enrollment-reclaim path —
  // the unique index is partial on `$type: 'string'`, so null frees the slot
  // while any number of released rows may coexist.
  //
  // The profile itself is kept, only flagged: applications and trainings point
  // at it, and deleting it would orphan that history.
  if (existing.role === 'student') {
    const ts = nowIso();
    const res = await StudentModel.updateOne(
      { $or: [{ id: existing.studentId }, { userId: id }] },
      { $set: { enrollmentNumber: null, isDeleted: true, deletedAt: ts, updatedAt: ts } },
    );
    if (res.matchedCount === 0) {
      logger.warn('Deleted a student user with no linked profile', { userId: id });
    }
  }

  // Deleting a coordinator frees their department for a new assignment.
  if (existing.role === 'coordinator') {
    const all = await repos.departments.all();
    const own = all.find((d) => d.coordinatorId === id);
    if (own) await repos.departments.update(own.id, { coordinatorId: null, coordinatorName: null });
  }
  await recordAudit({ actor, action: 'USER_DELETED', entity: 'user', entityId: id, previousValue: { isDeleted: false }, newValue: { isDeleted: true } });
  await notify({ title: 'User deleted', message: `${existing.name} was soft-deleted.`, type: 'user', entityId: id });
}

export async function searchRosterUsers(role: 'coordinator' | 'internship_cell', search?: string): Promise<SafeUser[]> {
  const result = await repos.users.list({
    role,
    search,
    page: 1,
    limit: 20,
    status: 'active',
    sortDir: 'asc',
    includeDeleted: false,
  });
  return result.items.map(toSafeUser);
}

export async function bulkCreateUsers(
  actor: ActorContext,
  items: BulkImportItem[],
): Promise<{ imported: { name: string; email: string; phone?: string; role: string; department?: string | null; tempPassword?: string }[]; errors: string[] }> {
  const errors: string[] = [];
  const validDocs: { doc: User; plainTextPass: string; claimDeptId?: string }[] = [];
  const emailsSeen = new Set<string>();
  const phonesSeen = new Set<string>();
  // Departments claimed by earlier rows of THIS file (1 dept = 1 coordinator).
  const deptsClaimedInFile = new Set<string>();
  const allDepartments = await repos.departments.all();

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const rowNum = i + 1;
    const email = item.email.toLowerCase().trim();
    const phone = String(item.phone ?? '').trim();

    if (emailsSeen.has(email)) {
      errors.push(`Row ${rowNum}: Duplicate email "${email}" in import list.`);
      continue;
    }
    emailsSeen.add(email);

    if (!/^[6-9]\d{9}$/.test(phone)) {
      errors.push(`Row ${rowNum}: "${phone || '(blank)'}" is not a valid 10-digit mobile number.`);
      continue;
    }
    if (phonesSeen.has(phone)) {
      errors.push(`Row ${rowNum}: Duplicate phone "${phone}" in import list.`);
      continue;
    }
    phonesSeen.add(phone);

    const existing = await repos.users.findByEmail(email);
    if (existing && !existing.isDeleted) {
      errors.push(`Row ${rowNum}: User with email "${email}" already exists.`);
      continue;
    }

    // Department Coordinator: department is MANDATORY, must be one of the 78
    // administrative departments, and must not already have a coordinator —
    // neither in the DB nor claimed by an earlier row of this same file.
    let departmentName: string | null = null;
    let claimDeptId: string | undefined;
    if (item.role === 'coordinator') {
      const wanted = String(item.department ?? '').trim();
      if (!wanted) {
        errors.push(`Row ${rowNum}: Coordinators need a "department" — one of the administrative departments.`);
        continue;
      }
      const dept = allDepartments.find(
        (d) => !d.isDeleted && d.name.toLowerCase() === wanted.toLowerCase(),
      );
      if (!dept) {
        errors.push(`Row ${rowNum}: Department "${wanted}" not found. It must exactly match an administrative department name.`);
        continue;
      }
      if (dept.coordinatorId) {
        errors.push(`Row ${rowNum}: ${dept.name} already has a coordinator (${dept.coordinatorName ?? dept.coordinatorId}).`);
        continue;
      }
      if (deptsClaimedInFile.has(dept.id)) {
        errors.push(`Row ${rowNum}: ${dept.name} is already assigned to an earlier row in this file.`);
        continue;
      }
      deptsClaimedInFile.add(dept.id);
      departmentName = dept.name;
      claimDeptId = dept.id;
    } else if (item.department) {
      departmentName = canonicalDept(item.department) || sanitizeText(item.department) || null;
    }

    const tempPassword = generatePassword();
    const ts = nowIso();
    const doc: User = {
      id: makeId('usr'),
      name: sanitizeText(item.name),
      email,
      role: item.role,
      department: departmentName,
      phone,
      status: 'active',
      passwordHash: await hashPassword(tempPassword),
      lastLoginAt: null,
      isDeleted: false,
      deletedAt: null,
      createdAt: ts,
      updatedAt: ts,
    };
    validDocs.push({ doc, plainTextPass: tempPassword, claimDeptId });
  }

  const imported: { name: string; email: string; phone?: string; role: string; department?: string | null; tempPassword?: string }[] = [];
  for (const item of validDocs) {
    const saved = await repos.users.create(item.doc);
    // Claim the department for the coordinator (1:1 link).
    if (item.claimDeptId) {
      await repos.departments.update(item.claimDeptId, { coordinatorId: saved.id, coordinatorName: saved.name });
    }
    imported.push({
      name: saved.name,
      email: saved.email,
      phone: saved.phone,
      role: saved.role,
      department: saved.department,
      tempPassword: item.plainTextPass,
    });
    // Best-effort welcome email with sign-in credentials — never blocks import.
    void sendTemplateEmail({
      to: saved.email,
      toName: saved.name,
      template: 'account_created',
      data: { name: saved.name, email: saved.email, tempPassword: item.plainTextPass },
    }).catch(() => {});
  }

  if (imported.length > 0) {
    await recordAudit({
      actor,
      action: 'USERS_BULK_IMPORTED',
      entity: 'user',
      entityId: 'multiple',
      newValue: {
        count: imported.length,
        roles: [...new Set(imported.map((u) => u.role))],
      },
    });

    await notify({
      title: 'Bulk import complete',
      message: `Successfully imported ${imported.length} user roster entries.`,
      type: 'user',
    });
  }

  return { imported, errors };
}

export async function bulkUpdateUserStatus(
  actor: ActorContext,
  input: BulkStatusInput,
): Promise<{ modifiedCount: number }> {
  let userIds: string[] = [];

  if (input.ids && input.ids.length > 0) {
    userIds = input.ids;
  } else if (input.department) {
    const canonicalName = canonicalDept(input.department);
    const users = await repos.users.all();
    userIds = users
      .filter((u) => !u.isDeleted && u.department === canonicalName)
      .map((u) => u.id);
  }

  if (userIds.length === 0) {
    return { modifiedCount: 0 };
  }
  if (input.status === 'suspended') await guardAdminAccess(actor, userIds, 'suspend');

  let modifiedCount = 0;
  for (const id of userIds) {
    const updated = await repos.users.update(id, { status: input.status, updatedAt: nowIso() });
    if (updated) {
      modifiedCount++;
      if (input.status === 'suspended') {
        await repos.sessions.revokeForUser(id);
      }
    }
  }

  if (modifiedCount > 0) {
    await recordAudit({
      actor,
      action: 'USERS_BULK_STATUS_CHANGED',
      entity: 'user',
      entityId: 'multiple',
      newValue: {
        count: modifiedCount,
        status: input.status,
        affectedIds: userIds,
      },
    });

    await notify({
      title: 'Bulk status update',
      message: `Updated status to ${input.status} for ${modifiedCount} users.`,
      type: 'user',
    });
  }

  return { modifiedCount };
}
