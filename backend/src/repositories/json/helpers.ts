import { paginate } from '../../utils/http';

/** Sort a list by a key + direction (string/number aware). */
export function sortBy<T>(items: T[], key: keyof T, dir: 'asc' | 'desc' = 'desc'): T[] {
  const mul = dir === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    const av = a[key] as unknown as string | number;
    const bv = b[key] as unknown as string | number;
    if (av == null) return 1;
    if (bv == null) return -1;
    if (av < bv) return -1 * mul;
    if (av > bv) return 1 * mul;
    return 0;
  });
}

/** Page a pre-filtered+sorted list. */
export function page<T>(items: T[], pageNum: number, limit: number) {
  const start = (pageNum - 1) * limit;
  return paginate(items.slice(start, start + limit), items.length, pageNum, limit);
}
