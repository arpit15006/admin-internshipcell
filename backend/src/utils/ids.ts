import { randomUUID } from 'crypto';

export function makeId(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
}
export function nowIso(): string {
  return new Date().toISOString();
}
