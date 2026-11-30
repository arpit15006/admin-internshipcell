import mongoose from 'mongoose';
import { logger } from '../config/logger';
import { clean } from '../repositories/mongo/helpers';

/**
 * Canonical mapping: logical collection name → alias collection names
 * that may exist in the shared MongoDB database (written by sibling portals).
 *
 * ORDER MATTERS: the first alias is treated as the primary (preferred) source.
 */
export const COLLECTION_ALIASES: Record<string, string[]> = {
  applications:   ['applications', 'studentApplications', 'internshipApplications'],
  internships:    ['advertisements', 'internships', 'postedInternships'],
  advertisements: ['advertisements', 'internships', 'postedInternships'],
  students:       ['students', 'studentProfiles'],
  users:          ['users', 'admins', 'coordinators', 'cellUsers'],
  notifications:  ['notifications', 'alerts'],
  emailLogs:      ['emailLogs', 'mailLogs'],
  auditLogs:      ['auditLogs', 'activityLogs'],
  securityEvents: ['securityEvents', 'securityLogs'],
  departments:    ['departments'],
  cells:          ['cells', 'internshipCells'],
  trainings:      ['trainings', 'trainingRecords'],
  attendance:     ['attendance', 'attendanceRecords', 'dailyAttendance'],
};

// ---------------------------------------------------------------------------
// Field normalisation (one-way: legacy → canonical).
// Applied to every document on read; NEVER written back.
// ---------------------------------------------------------------------------

/**
 * Status translation table: any legacy or sibling-portal status string
 * is mapped to the canonical ApplicationWorkflowState value.
 * Legacy strings NEVER leave this layer — they are not exposed through
 * the API, UI, or shared types.
 */
export const LEGACY_STATUS_TO_CANONICAL: Record<string, string> = {
  // Canonical pass-throughs
  'Applied':                'Applied',
  'Interview Scheduled':    'Interview Scheduled',
  'Selected For Training':  'Selected For Training',
  'Training In Progress':   'Training In Progress',
  'Training Completed':     'Training Completed',
  'Rejected':               'Rejected',
  'Ready To Join':          'Ready To Join',
  'Joined':                 'Joined',

  // Legacy / sibling-portal statuses → canonical mapping
  'Pending':                'Applied',
  'Under Review':           'Applied',
  'Shortlisted':            'Interview Scheduled',   // Round1 boundary
  'Round1Completed':        'Interview Scheduled',   // legacy field
  'Interview Completed':    'Selected For Training',
  'Training':               'Training In Progress',
  'Selected':               'Selected For Training',
};

/** Normalise a status value to its canonical form. Returns the value unchanged
 *  if it is already canonical or unrecognised (avoids silent data loss). */
export function normaliseStatus(raw: unknown): string {
  const s = String(raw ?? '');
  return LEGACY_STATUS_TO_CANONICAL[s] ?? s;
}

// ---------------------------------------------------------------------------
// Id resolution — used for deduplication
// ---------------------------------------------------------------------------
export function getEntityId(doc: Record<string, unknown>): string | null {
  const keys = [
    'id', '_id',
    'applicationId', 'studentId', 'internshipId', 'advertisementId',
    'departmentId', 'cellId', 'notificationId', 'auditId',
    'securityEventId', 'emailLogId', 'trainingId',
  ];
  for (const k of keys) {
    const v = doc[k];
    if (v != null) return String(v);
  }
  return null;
}

// ---------------------------------------------------------------------------
// buildUnionPipeline — the ONLY way repositories fetch cross-collection data.
//
// Design:
//   1. Discover which aliases actually exist in the database.
//   2. Build a MongoDB aggregation pipeline that starts from the primary
//      collection and $unionWith each active alias.
//   3. Deduplication is performed in-pipeline via $group/$replaceRoot.
//   4. Sorting, filtering, skip/limit are pushed into the pipeline so ZERO
//      in-memory manipulation is needed in JS.
//
// This function returns a pipeline array; it does NOT execute it.
// Repositories call Model.aggregate(pipeline) on their Mongoose model.
// ---------------------------------------------------------------------------

export interface PipelineOptions {
  /** Additional $match stage injected before dedup (e.g. { isDeleted: false }). */
  match?: Record<string, unknown>;
  /** Sort spec, e.g. { createdAt: -1 }. Applied after deduplication. */
  sort?: Record<string, 1 | -1>;
  /** Skip N documents (for pagination). Applied after sort. */
  skip?: number;
  /** Limit N documents (for pagination). Applied after skip. */
  limit?: number;
  /** Fields to project. Null means return all fields. */
  project?: Record<string, 0 | 1>;
}

/**
 * Resolve which collection aliases are currently present in the database.
 * Returns the list of live aliases for a given logical collection name.
 */
/**
 * Collection names, remembered for a minute: every repository read used to ask
 * the server for the list first, one extra round-trip per query. A collection
 * missing from the list is still queried by its primary name (below).
 */
const COLLECTIONS_TTL_MS = 60_000;
let collectionNames: { at: number; names: Promise<Set<string>> } | null = null;
function existingCollectionNames(db: NonNullable<typeof mongoose.connection.db>): Promise<Set<string>> {
  if (collectionNames && Date.now() - collectionNames.at < COLLECTIONS_TTL_MS) return collectionNames.names;
  const entry = {
    at: Date.now(),
    names: db.listCollections({}, { nameOnly: true }).toArray().then((cs) => new Set(cs.map((c) => c.name))),
  };
  collectionNames = entry;
  entry.names.catch(() => {
    if (collectionNames === entry) collectionNames = null;
  });
  return entry.names;
}

export async function resolveActiveAliases(logicalName: string): Promise<string[]> {
  const db = mongoose.connection.db;
  if (!db) return [logicalName];

  const existing = await existingCollectionNames(db);

  const aliases = COLLECTION_ALIASES[logicalName] ?? [logicalName];
  const active = aliases.filter((n) => existing.has(n));

  // Always include at least the primary (or logical name) so writes work.
  if (active.length === 0) {
    active.push(aliases[0] ?? logicalName);
  }

  return active;
}

/**
 * Build a MongoDB aggregation pipeline that unions all active alias
 * collections, deduplicates by entity id, and applies filtering,
 * sorting, skip, and limit — entirely within MongoDB.
 *
 * @param primaryCollection  The Mongoose model's bound collection name.
 * @param unionCollections   Additional alias collections to union (without primary).
 * @param opts               Match, sort, skip, limit, project.
 */
export function buildUnionPipeline(
  primaryCollection: string,
  unionCollections: string[],
  opts: PipelineOptions = {},
): Record<string, unknown>[] {
  const pipeline: Record<string, unknown>[] = [];

  // 1. Union all alias collections into the primary stream.
  for (const col of unionCollections) {
    if (col !== primaryCollection) {
      pipeline.push({ $unionWith: { coll: col } });
    }
  }

  // 2. Apply pre-dedup match filter (e.g. { isDeleted: false }).
  if (opts.match && Object.keys(opts.match).length > 0) {
    pipeline.push({ $match: opts.match });
  }

  // 3. Deduplicate: keep the document with the preferred id (first seen).
  //    We add a sort BEFORE grouping to prefer non-deleted, active records.
  pipeline.push({
    $sort: {
      // Non-deleted docs first
      isDeleted: 1,
      // Active status preferred over archived/suspended
      status: 1,
      // Prefer most recently updated
      updatedAt: -1,
      createdAt: -1,
    },
  });

  // Compute a stable dedup key: prefer our string `id` over Mongo's _id.
  pipeline.push({
    $addFields: {
      _dedupKey: {
        $cond: {
          if: { $gt: ['$id', null] },
          then: '$id',
          else: { $toString: '$_id' },
        },
      },
    },
  });

  pipeline.push({
    $group: {
      _id: '$_dedupKey',
      doc: { $first: '$$ROOT' },
    },
  });

  pipeline.push({ $replaceRoot: { newRoot: '$doc' } });

  // 4. Apply post-dedup sort (the real sort for results).
  if (opts.sort && Object.keys(opts.sort).length > 0) {
    pipeline.push({ $sort: opts.sort });
  } else {
    // Default: newest first.
    pipeline.push({ $sort: { createdAt: -1 } });
  }

  // 5. Pagination.
  if (typeof opts.skip === 'number' && opts.skip > 0) {
    pipeline.push({ $skip: opts.skip });
  }
  if (typeof opts.limit === 'number' && opts.limit > 0) {
    pipeline.push({ $limit: opts.limit });
  }

  // 6. Field projection.
  if (opts.project && Object.keys(opts.project).length > 0) {
    pipeline.push({ $project: opts.project });
  }

  return pipeline;
}

/**
 * Count pipeline — same union + dedup but ends with $count instead of
 * sort/skip/limit. Used alongside `buildUnionPipeline` for pagination totals.
 */
export function buildCountPipeline(
  primaryCollection: string,
  unionCollections: string[],
  match: Record<string, unknown> = {},
): Record<string, unknown>[] {
  const pipeline: Record<string, unknown>[] = [];

  for (const col of unionCollections) {
    if (col !== primaryCollection) {
      pipeline.push({ $unionWith: { coll: col } });
    }
  }

  if (Object.keys(match).length > 0) {
    pipeline.push({ $match: match });
  }

  pipeline.push({
    $addFields: {
      _dedupKey: {
        $cond: {
          if: { $gt: ['$id', null] },
          then: '$id',
          else: { $toString: '$_id' },
        },
      },
    },
  });

  pipeline.push({
    $group: {
      _id: '$_dedupKey',
      doc: { $first: '$$ROOT' },
    },
  });

  pipeline.push({ $count: 'total' });

  return pipeline;
}

/**
 * Execute a union pipeline via an already-existing Mongoose model's
 * aggregate runner, which handles the connection lifecycle.
 *
 * @param Model          Any Mongoose Model (its collection is the primary).
 * @param unionNames     Active alias collection names (including or excluding primary).
 * @param opts           Pipeline options.
 */
export async function runUnionQuery<T = Record<string, unknown>>(
  Model: mongoose.Model<any>,
  unionNames: string[],
  opts: PipelineOptions = {},
): Promise<T[]> {
  const primary = Model.collection.name;
  const pipeline = buildUnionPipeline(primary, unionNames, opts);

  try {
    const raw = (await Model.aggregate(pipeline as never)) as Record<string, unknown>[];
    // Mongoose's toJSON/toObject transforms do NOT fire on .aggregate() results.
    // We must manually strip _id, __v, and _dedupKey from every document.
    return raw.map((doc) => clean<T>(doc));
  } catch (err) {
    logger.error(`[UNION_QUERY] Aggregation failed on "${primary}"`, { err, unionNames });
    return [];
  }
}

/**
 * Execute a count pipeline and return the total number of deduplicated
 * documents matching the given filter.
 */
/**
 * Count rows per value of `field`, de-duplicated across the alias union exactly
 * like runCountQuery, in the order each value first appears. Used where a page
 * only needs totals, instead of loading every row into memory.
 */
export async function runGroupCount(
  Model: mongoose.Model<any>,
  unionNames: string[],
  field: string,
  match: Record<string, unknown> = {},
): Promise<{ key: string; count: number }[]> {
  const pipeline = buildCountPipeline(Model.collection.name, unionNames, match);
  pipeline.pop(); // drop the final $count
  pipeline.push(
    { $group: { _id: `$doc.${field}`, count: { $sum: 1 }, first: { $min: '$doc._id' } } },
    { $sort: { first: 1 } },
  );
  try {
    const rows = (await Model.aggregate(pipeline as never)) as { _id: unknown; count: number }[];
    return rows.map((r) => ({ key: r._id == null ? '' : String(r._id), count: r.count }));
  } catch (err) {
    logger.error(`[GROUP_COUNT] Count failed on "${Model.collection.name}"`, { err });
    return [];
  }
}

export async function runCountQuery(
  Model: mongoose.Model<any>,
  unionNames: string[],
  match: Record<string, unknown> = {},
): Promise<number> {
  const primary = Model.collection.name;
  const pipeline = buildCountPipeline(primary, unionNames, match);

  try {
    const result = (await Model.aggregate(pipeline as never)) as { total: number }[];
    return result[0]?.total ?? 0;
  } catch (err) {
    logger.error(`[COUNT_QUERY] Count failed on "${primary}"`, { err });
    return 0;
  }
}
