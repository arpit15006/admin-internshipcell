import type { User, UserQuery } from '@admin/shared';
import type { UserRepository } from '../types';
import { mutateCollection, readCollection } from '../jsonStore';
import { nowIso } from '../../utils/ids';
import { page, sortBy } from './helpers';

const COLLECTION = 'users';

function applyFilters(items: User[], q: UserQuery): User[] {
  let out = items;
  if (!q.includeDeleted) out = out.filter((u) => !u.isDeleted);
  if (q.role) out = out.filter((u) => u.role === q.role);
  if (q.department) out = out.filter((u) => u.department === q.department);
  if (q.status) out = out.filter((u) => u.status === q.status);
  if (q.search) {
    const s = q.search.toLowerCase();
    out = out.filter(
      (u) => u.name.toLowerCase().includes(s) || u.email.toLowerCase().includes(s),
    );
  }
  return out;
}

export const jsonUserRepo: UserRepository = {
  async list(query) {
    const all = (await readCollection<User>(COLLECTION)).filter(
      // Mirrors the Mongo repo: the break-glass account is never rostered.
      (u) => (u as User & { isBreakGlass?: boolean }).isBreakGlass !== true,
    );
    const filtered = sortBy(applyFilters(all, query), (query.sortBy as keyof User) ?? 'createdAt', query.sortDir);
    return page(filtered, query.page, query.limit);
  },
  async findById(id) {
    const all = await readCollection<User>(COLLECTION);
    return all.find((u) => u.id === id) ?? null;
  },
  async findByEmail(email) {
    const all = await readCollection<User>(COLLECTION);
    return all.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null;
  },
  async create(doc) {
    return mutateCollection<User, User>(COLLECTION, (items) => {
      items.push(doc);
      return { data: items, result: doc };
    });
  },
  async update(id, patch) {
    return mutateCollection<User, User | null>(COLLECTION, (items) => {
      const idx = items.findIndex((u) => u.id === id);
      if (idx === -1) return { data: items, result: null };
      items[idx] = { ...items[idx], ...patch, updatedAt: nowIso() };
      return { data: items, result: items[idx] };
    });
  },
  async all() {
    return readCollection<User>(COLLECTION);
  },
};
