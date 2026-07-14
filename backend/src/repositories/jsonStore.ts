import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import { logger } from '../config/logger';

/**
 * jsonStore — mock persistence with a per-file async mutex so concurrent
 * read-modify-write cycles can't corrupt a file. Atomic writes (temp + rename).
 * The ONLY module that touches the filesystem for data.
 */
const DATA_DIR = path.resolve(process.cwd(), 'src', 'data');
const locks = new Map<string, Promise<unknown>>();

function filePath(name: string): string {
  return path.join(DATA_DIR, `${name}.json`);
}

async function ensureFile(name: string): Promise<void> {
  const fp = filePath(name);
  if (!fsSync.existsSync(DATA_DIR)) await fs.mkdir(DATA_DIR, { recursive: true });
  if (!fsSync.existsSync(fp)) await fs.writeFile(fp, '[]', 'utf-8');
}

export async function readCollection<T>(name: string): Promise<T[]> {
  await ensureFile(name);
  try {
    const raw = await fs.readFile(filePath(name), 'utf-8');
    return raw.trim() ? (JSON.parse(raw) as T[]) : [];
  } catch (err) {
    logger.error('jsonStore.readCollection failed', { name, err });
    throw err;
  }
}

/** Read a single-document collection (e.g. settings). */
export async function readDocument<T>(name: string, fallback: T): Promise<T> {
  await ensureFile(name);
  try {
    const raw = await fs.readFile(filePath(name), 'utf-8');
    if (!raw.trim() || raw.trim() === '[]') return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeRaw(name: string, data: unknown): Promise<void> {
  const fp = filePath(name);
  const tmp = `${fp}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf-8');
  await fs.rename(tmp, fp);
}

export async function mutateCollection<T, R>(
  name: string,
  mutator: (current: T[]) => { data: T[]; result: R } | Promise<{ data: T[]; result: R }>,
): Promise<R> {
  const prev = locks.get(name) ?? Promise.resolve();
  const run = prev
    .catch(() => undefined)
    .then(async () => {
      const current = await readCollection<T>(name);
      const { data, result } = await mutator(current);
      await writeRaw(name, data);
      return result;
    });
  locks.set(name, run.then(() => undefined, () => undefined));
  return run;
}

export async function writeDocument<T>(name: string, doc: T): Promise<void> {
  const prev = locks.get(name) ?? Promise.resolve();
  const run = prev.catch(() => undefined).then(() => writeRaw(name, doc));
  locks.set(name, run.then(() => undefined, () => undefined));
  await run;
}

export async function overwriteCollection<T>(name: string, data: T[]): Promise<void> {
  await mutateCollection<T, void>(name, () => ({ data, result: undefined }));
}
