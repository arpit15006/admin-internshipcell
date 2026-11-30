import mongoose from 'mongoose';
import { logger } from '../config/logger';
import { emitChange } from './io';
import { invalidateApplications } from '../repositories/mongo/systemRepos';

/**
 * Watch every shared collection the Admin dashboard/lists derive from and
 * broadcast a `data:changed` event on any write (from any of the four portals).
 */
const WATCHED = new Set([
  'users', 'admins', 'coordinators', 'cellUsers',
  'departments', 'department',
  'cells', 'internshipCells', 'tecCells',
  'students', 'studentProfiles',
  'internships', 'advertisements', 'postedInternships',
  'applications', 'studentApplications', 'internshipApplications',
  'emailLogs', 'mailLogs',
  'securityEvents', 'securityLogs',
  'sessions',
  'notifications', 'alerts', 'messages',
  'auditLogs', 'activityLogs',
  'problemLogs', 'incidents',
]);

const RESOURCE: Record<string, string> = {
  problemLogs: 'problems',
  incidents: 'incidents',
  users: 'users',
  admins: 'users',
  coordinators: 'users',
  cellUsers: 'users',
  
  departments: 'departments',
  department: 'departments',
  
  cells: 'cells',
  internshipCells: 'cells',
  tecCells: 'cells',
  
  students: 'students',
  studentProfiles: 'students',
  
  internships: 'internships',
  advertisements: 'advertisements',
  postedInternships: 'internships',
  
  applications: 'applications',
  studentApplications: 'applications',
  internshipApplications: 'applications',
  
  emailLogs: 'emails',
  mailLogs: 'emails',
  
  securityEvents: 'security',
  securityLogs: 'security',
  sessions: 'security',
  
  notifications: 'notifications',
  alerts: 'notifications',
  messages: 'notifications',
  
  auditLogs: 'audit',
  activityLogs: 'audit',
};

// Collections whose changes should also refresh the dashboard metrics.
const DASHBOARD_COLLS = new Set([
  'users', 'admins', 'coordinators', 'cellUsers',
  'departments', 'department',
  'cells', 'internshipCells', 'tecCells',
  'students', 'studentProfiles',
  'applications', 'studentApplications', 'internshipApplications',
  'advertisements', 'internships', 'postedInternships',
  'emailLogs', 'mailLogs',
  'securityEvents', 'securityLogs',
]);

let started = false;
type DbChangeStream = ReturnType<NonNullable<typeof mongoose.connection.db>['watch']>;
// Handle on the live stream so shutdown can close it deterministically.
let activeStream: DbChangeStream | null = null;
let reconnectAttempts = 0;
let streamStartedAt = 0;

export function startChangeStream(): void {
  if (started) return;
  const db = mongoose.connection.db;
  if (!db) {
    logger.warn('startChangeStream: no DB connection yet');
    return;
  }
  started = true;
  streamStartedAt = Date.now();

  const stream = db.watch([], { fullDocument: 'updateLookup' });
  activeStream = stream;

  stream.on('change', (change: unknown) => {
    const c = change as {
      operationType?: string;
      ns?: { coll?: string };
      documentKey?: { _id?: unknown };
      fullDocument?: { id?: string };
    };
    const coll = c.ns?.coll;
    if (!coll || !WATCHED.has(coll)) return;

    // Before telling the browsers, so their refetch does not read the old copy.
    if (coll === 'applications' || coll === 'studentApplications' || coll === 'internshipApplications') {
      invalidateApplications();
    }

    emitChange({
      resource: RESOURCE[coll] ?? coll,
      action: c.operationType ?? 'update',
      id: c.fullDocument?.id ?? (c.documentKey?._id ? String(c.documentKey._id) : undefined),
    });
    if (DASHBOARD_COLLS.has(coll)) {
      emitChange({ resource: 'dashboard', action: c.operationType ?? 'update' });
    }
  });

  stream.on('error', (err: unknown) => {
    logger.error('change stream error', { err });
    started = false;
    // If the stream had been healthy for a while, treat this as a fresh failure
    // so a long-lived stream doesn't inherit a huge backoff from old blips.
    if (Date.now() - streamStartedAt > 60_000) reconnectAttempts = 0;
    reconnectAttempts += 1;
    // Exponential backoff + jitter — avoids a reconnect storm hammering Atlas
    // (all portals retrying at a fixed 3s amplifies M0 TLS handshake failures).
    const delay = Math.min(3000 * 2 ** (reconnectAttempts - 1), 60_000) + Math.floor(Math.random() * 1000);
    logger.warn(`change stream reconnect in ${delay}ms (attempt ${reconnectAttempts})`);
    setTimeout(() => startChangeStream(), delay);
  });

  logger.info('MongoDB change stream started (real-time sync active)');
}

/**
 * Close the change stream during shutdown. Without this the stream's error
 * handler fires while the process is tearing down and schedules a reconnect
 * timer on a dying process.
 */
export function stopChangeStream(): void {
  started = false;
  const stream = activeStream;
  activeStream = null;
  if (!stream) return;
  stream.removeAllListeners();
  void stream.close().catch(() => {});
}
