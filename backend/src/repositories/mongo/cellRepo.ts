import type { Cell, CellQuery } from '@admin/shared';
import type { CellRepository } from '../types';
import { CellModel } from '../../db/models';
import { nowIso } from '../../utils/ids';
import { paginate } from '../../utils/http';
import { toCell, toCells } from './mappers';
import { aggregateCollection } from '../../utils/compatibility';

/** Generic helper to sort, search, and paginate the merged dataset */
function queryMergedDataset(items: any[], query: any, searchFields: string[], defaultSortField = 'createdAt'): any {
  let out = [...items];
  
  // 1. Search
  if (query.search) {
    const s = query.search.toLowerCase();
    out = out.filter(item => 
      searchFields.some(field => {
        const val = item[field];
        return val && String(val).toLowerCase().includes(s);
      })
    );
  }

  // 2. Sort
  const sortKey = query.sortBy ?? defaultSortField;
  const dir = query.sortDir === 'asc' ? 1 : -1;
  out.sort((a, b) => {
    const valA = a[sortKey];
    const valB = b[sortKey];
    if (valA == null && valB != null) return 1;
    if (valA != null && valB == null) return -1;
    if (valA < valB) return -1 * dir;
    if (valA > valB) return 1 * dir;
    return 0;
  });

  // 3. Paginate
  const total = out.length;
  const skip = (query.page - 1) * query.limit;
  const pageItems = out.slice(skip, skip + query.limit);

  return { items: pageItems, total };
}

export const mongoCellRepo: CellRepository = {
  async list(query: CellQuery) {
    const all = await aggregateCollection('cells');
    let filtered = all;
    if (!query.includeDeleted) filtered = filtered.filter(x => !x.isDeleted);
    if (query.status) filtered = filtered.filter(x => x.status === query.status);
    
    const { items, total } = queryMergedDataset(filtered, query, ['name', 'cellName'], 'createdAt');
    return paginate(toCells(items), total, query.page, query.limit);
  },
  async findById(id) {
    const doc = (await aggregateCollection('cells')).find(x => x.id === id || x.cellId === id);
    return doc ? toCell(doc) : null;
  },
  async create(doc) {
    await CellModel.create(doc);
    return doc;
  },
  async update(id, patch) {
    const doc = await CellModel.findOneAndUpdate(
      { $or: [{ id }, { cellId: id }] },
      { $set: { ...patch, updatedAt: nowIso() } },
      { new: true },
    ).lean();
    return doc ? toCell(doc) : null;
  },
  async all() {
    return toCells(await aggregateCollection('cells'));
  },
};
