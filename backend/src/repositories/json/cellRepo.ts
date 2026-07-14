import type { Cell, CellQuery } from '@admin/shared';
import type { CellRepository } from '../types';
import { mutateCollection, readCollection } from '../jsonStore';
import { nowIso } from '../../utils/ids';
import { page, sortBy } from './helpers';

const COLLECTION = 'cells';

function applyFilters(items: Cell[], q: CellQuery): Cell[] {
  let out = items;
  if (!q.includeDeleted) out = out.filter((c) => !c.isDeleted);
  if (q.status) out = out.filter((c) => c.status === q.status);
  if (q.search) {
    const s = q.search.toLowerCase();
    out = out.filter((c) => c.name.toLowerCase().includes(s));
  }
  return out;
}

export const jsonCellRepo: CellRepository = {
  async list(query) {
    const all = await readCollection<Cell>(COLLECTION);
    const filtered = sortBy(applyFilters(all, query), (query.sortBy as keyof Cell) ?? 'createdAt', query.sortDir);
    return page(filtered, query.page, query.limit);
  },
  async findById(id) {
    const all = await readCollection<Cell>(COLLECTION);
    return all.find((c) => c.id === id) ?? null;
  },
  async create(doc) {
    return mutateCollection<Cell, Cell>(COLLECTION, (items) => {
      items.push(doc);
      return { data: items, result: doc };
    });
  },
  async update(id, patch) {
    return mutateCollection<Cell, Cell | null>(COLLECTION, (items) => {
      const idx = items.findIndex((c) => c.id === id);
      if (idx === -1) return { data: items, result: null };
      items[idx] = { ...items[idx], ...patch, updatedAt: nowIso() };
      return { data: items, result: items[idx] };
    });
  },
  async all() {
    return readCollection<Cell>(COLLECTION);
  },
};
