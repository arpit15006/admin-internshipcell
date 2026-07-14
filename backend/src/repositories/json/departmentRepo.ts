import type { Department_, DepartmentQuery } from '@admin/shared';
import type { DepartmentRepository } from '../types';
import { mutateCollection, readCollection } from '../jsonStore';
import { nowIso } from '../../utils/ids';
import { page, sortBy } from './helpers';

const COLLECTION = 'departments';

function applyFilters(items: Department_[], q: DepartmentQuery): Department_[] {
  let out = items;
  if (!q.includeDeleted) out = out.filter((d) => !d.isDeleted);
  if (q.status) out = out.filter((d) => d.status === q.status);
  if (q.search) {
    const s = q.search.toLowerCase();
    out = out.filter(
      (d) => d.name.toLowerCase().includes(s) || d.code.toLowerCase().includes(s),
    );
  }
  return out;
}

export const jsonDepartmentRepo: DepartmentRepository = {
  async list(query) {
    const all = await readCollection<Department_>(COLLECTION);
    const filtered = sortBy(applyFilters(all, query), (query.sortBy as keyof Department_) ?? 'createdAt', query.sortDir);
    return page(filtered, query.page, query.limit);
  },
  async findById(id) {
    const all = await readCollection<Department_>(COLLECTION);
    return all.find((d) => d.id === id) ?? null;
  },
  async create(doc) {
    return mutateCollection<Department_, Department_>(COLLECTION, (items) => {
      items.push(doc);
      return { data: items, result: doc };
    });
  },
  async update(id, patch) {
    return mutateCollection<Department_, Department_ | null>(COLLECTION, (items) => {
      const idx = items.findIndex((d) => d.id === id);
      if (idx === -1) return { data: items, result: null };
      items[idx] = { ...items[idx], ...patch, updatedAt: nowIso() };
      return { data: items, result: items[idx] };
    });
  },
  async all() {
    return readCollection<Department_>(COLLECTION);
  },
};
