import type { Cell, CellQuery } from '@admin/shared';
import type { CellRepository } from '../types';
import { CellModel } from '../../db/models';
import { nowIso } from '../../utils/ids';
import { paginate } from '../../utils/http';
import { toCell, toCells } from './mappers';
import { resolveActiveAliases, runUnionQuery, runCountQuery } from '../../utils/compatibility';

export const mongoCellRepo: CellRepository = {
  async list(query: CellQuery) {
    const aliases = await resolveActiveAliases('cells');

    const match: Record<string, unknown> = {};
    if (!query.includeDeleted) match.isDeleted = { $ne: true };
    if (query.status) match.status = query.status;
    if (query.search) {
      const rx = { $regex: query.search, $options: 'i' };
      match.$or = [{ name: rx }, { cellName: rx }];
    }

    const sortField = (query.sortBy ?? 'createdAt') as string;
    const sortDir = query.sortDir === 'asc' ? 1 : -1;

    const total = await runCountQuery(CellModel, aliases, match);
    const skip = (query.page - 1) * query.limit;

    const items = await runUnionQuery<Record<string, unknown>>(CellModel, aliases, {
      match,
      sort: { [sortField]: sortDir as 1 | -1 },
      skip,
      limit: query.limit,
    });

    return paginate(toCells(items), total, query.page, query.limit);
  },

  async findById(id) {
    const aliases = await resolveActiveAliases('cells');
    const results = await runUnionQuery<Record<string, unknown>>(CellModel, aliases, {
      match: { $or: [{ id }, { cellId: id }] },
      limit: 1,
    });
    return results[0] ? toCell(results[0]) : null;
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
    const aliases = await resolveActiveAliases('cells');
    const raws = await runUnionQuery<Record<string, unknown>>(CellModel, aliases, {
      match: { isDeleted: { $ne: true } },
    });
    return toCells(raws);
  },
};
