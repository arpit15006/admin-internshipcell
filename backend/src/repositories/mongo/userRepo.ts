import type { User, UserQuery } from '@admin/shared';
import type { UserRepository } from '../types';
import { UserModel } from '../../db/models';
import { nowIso } from '../../utils/ids';
import { paginate } from '../../utils/http';
import { clean } from './helpers';
import {
  COLLECTION_ALIASES,
  resolveActiveAliases,
  runUnionQuery,
  runCountQuery,
} from '../../utils/compatibility';

export const mongoUserRepo: UserRepository = {
  async list(query: UserQuery) {
    const aliases = await resolveActiveAliases('users');

    // Build match filter for the pipeline
    const match: Record<string, unknown> = {};
    // The break-glass account never appears in the roster. findById and
    // findByEmail deliberately do NOT filter it: it must still be able to log
    // in, and the audit log must still be able to resolve its name.
    match.isBreakGlass = { $ne: true };
    if (!query.includeDeleted) match.isDeleted = { $ne: true };
    if (query.role) match.role = query.role;
    if (query.department) match.department = query.department;
    if (query.status) match.status = query.status;
    if (query.search) {
      const rx = { $regex: query.search, $options: 'i' };
      match.$or = [{ name: rx }, { email: rx }];
    }

    const sortField = (query.sortBy ?? 'createdAt') as string;
    const sortDir = query.sortDir === 'asc' ? 1 : -1;

    // Get total count (no skip/limit)
    const total = await runCountQuery(UserModel, aliases, match);

    const skip = (query.page - 1) * query.limit;
    const items = await runUnionQuery<User>(UserModel, aliases, {
      match,
      sort: { [sortField]: sortDir as 1 | -1 },
      skip,
      limit: query.limit,
    });

    return paginate(items, total, query.page, query.limit);
  },

  async findById(id) {
    const aliases = await resolveActiveAliases('users');
    const results = await runUnionQuery<User>(UserModel, aliases, {
      match: { $or: [{ id }, { _id: id }] },
      limit: 1,
    });
    return results[0] ?? null;
  },

  async findByEmail(email) {
    const aliases = await resolveActiveAliases('users');
    // A deleted account keeps its row, so deleting a user and creating another
    // with the same address leaves two. Sort live rows first, or which one is
    // returned is arbitrary — and returning the deleted one would refuse the
    // replacement account at login while letting a third be created.
    const results = await runUnionQuery<User>(UserModel, aliases, {
      match: { email: { $regex: `^${email}$`, $options: 'i' } },
      sort: { isDeleted: 1 },
      limit: 1,
    });
    return results[0] ?? null;
  },

  async create(doc) {
    await UserModel.create(doc);
    return doc;
  },

  async update(id, patch) {
    const doc = await UserModel.findOneAndUpdate(
      { id },
      { $set: { ...patch, updatedAt: nowIso() } },
      { new: true },
    ).lean();
    return doc ? clean<User>(doc) : null;
  },

  async all() {
    const aliases = await resolveActiveAliases('users');
    return runUnionQuery<User>(UserModel, aliases, {
      match: { isDeleted: { $ne: true } },
    });
  },
};
