import type { Department_, DepartmentQuery } from '@admin/shared';
import type { DepartmentRepository } from '../types';
import { DepartmentModel } from '../../db/models';
import { nowIso } from '../../utils/ids';
import { paginate } from '../../utils/http';
import { clean } from './helpers';
import { resolveActiveAliases, runUnionQuery, runCountQuery } from '../../utils/compatibility';
import { toDepartment } from './mappers';

export const mongoDepartmentRepo: DepartmentRepository = {
  async list(query: DepartmentQuery) {
    const aliases = await resolveActiveAliases('departments');

    const match: Record<string, unknown> = {};
    if (!query.includeDeleted) match.isDeleted = { $ne: true };
    if (query.status) match.status = query.status;
    if (query.search) {
      const rx = { $regex: query.search, $options: 'i' };
      match.$or = [{ name: rx }, { code: rx }];
    }

    const sortField = (query.sortBy ?? 'name') as string;
    const sortDir = query.sortDir === 'asc' ? 1 : -1;

    const total = await runCountQuery(DepartmentModel, aliases, match);
    const skip = (query.page - 1) * query.limit;

    const items = await runUnionQuery<Department_>(DepartmentModel, aliases, {
      match,
      sort: { [sortField]: sortDir as 1 | -1 },
      skip,
      limit: query.limit,
    });

    return paginate(items.map((d) => toDepartment(d as unknown as Record<string, unknown>)), total, query.page, query.limit);
  },

  async findById(id) {
    const aliases = await resolveActiveAliases('departments');
    const results = await runUnionQuery<Record<string, unknown>>(DepartmentModel, aliases, {
      match: { id },
      limit: 1,
    });
    return results[0] ? toDepartment(results[0]) : null;
  },

  async create(doc) {
    await DepartmentModel.create(doc);
    return doc;
  },

  async update(id, patch) {
    const doc = await DepartmentModel.findOneAndUpdate(
      { id },
      { $set: { ...patch, updatedAt: nowIso() } },
      { new: true },
    ).lean();
    return doc ? clean<Department_>(doc) : null;
  },

  async all() {
    const aliases = await resolveActiveAliases('departments');
    const raws = await runUnionQuery<Record<string, unknown>>(DepartmentModel, aliases, {
      match: { isDeleted: { $ne: true } },
    });
    return raws.map(toDepartment);
  },
};
