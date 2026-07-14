import type { User, UserQuery } from '@admin/shared';
import type { UserRepository } from '../types';
import { UserModel } from '../../db/models';
import { nowIso } from '../../utils/ids';
import { paginate } from '../../utils/http';
import { clean, cleanMany, exactRegex, searchRegex } from './helpers';
import { aggregateCollection } from '../../utils/compatibility';

export const mongoUserRepo: UserRepository = {
  async list(query: UserQuery) {
    let items = (await aggregateCollection('users')) as User[];

    if (!query.includeDeleted) {
      items = items.filter((u) => (u as any).isDeleted !== true);
    }
    if (query.role) {
      items = items.filter((u) => u.role === query.role);
    }
    if (query.department) {
      items = items.filter((u) => (u as any).department === query.department);
    }
    if (query.status) {
      items = items.filter((u) => (u as any).status === query.status);
    }
    if (query.search) {
      const rx = searchRegex(query.search);
      items = items.filter((u) => rx.test(u.name) || rx.test(u.email));
    }

    const sortKey = (query.sortBy ?? 'createdAt') as keyof User;
    const mul = query.sortDir === 'asc' ? 1 : -1;
    items.sort((a, b) => {
      const av = a[sortKey] as unknown as string | number;
      const bv = b[sortKey] as unknown as string | number;
      if (av == null) return 1;
      if (bv == null) return -1;
      return av < bv ? -1 * mul : av > bv ? 1 * mul : 0;
    });

    const skip = (query.page - 1) * query.limit;
    const paginated = items.slice(skip, skip + query.limit);
    return paginate(cleanMany<User>(paginated), items.length, query.page, query.limit);
  },
  async findById(id) {
    const list = await aggregateCollection('users');
    const doc = list.find((u) => u.id === id);
    return doc ? clean<User>(doc) : null;
  },
  async findByEmail(email) {
    const list = await aggregateCollection('users');
    const rx = exactRegex(email);
    const doc = list.find((u) => rx.test(u.email));
    return doc ? clean<User>(doc) : null;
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
    return cleanMany<User>(await aggregateCollection('users'));
  },
};
