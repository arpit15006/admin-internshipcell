import os from 'os';
import path from 'path';
import mongoose from 'mongoose';

/**
 * Problem log: every warning and error this backend logs goes to the shared
 * `problemLogs` collection, with the likely cause and what to check when the
 * error is a known one. The Admin portal's Problem Log page reads it; nothing
 * is written to files.
 *
 *   - Best-effort: a failure here never reaches the request or the logger.
 *   - MongoDB down: entries wait in memory (up to MAX_PENDING) and are written
 *     once the connection is back, so an outage still shows up afterwards.
 *   - The same error repeating within REPEAT_WINDOW_MS raises `count` on the
 *     first entry instead of adding a new one.
 *   - Rows expire after PROBLEM_LOG_RETENTION_DAYS (default 180, TTL index
 *     created by the Admin backend).
 *
 * On by default in production; elsewhere set PROBLEMS_LOG=on. The same module
 * exists in all four backends: keep the KNOWN_CAUSES lists in step.
 */

export interface KnownCause {
  key: string;
  test: RegExp;
  cause: string;
  fix: string;
}

/** First match wins, so the specific patterns come before the general ones. */
export const KNOWN_CAUSES: KnownCause[] = [
  {
    key: 'mail-blocked-not-production',
    test: /EMAIL_DEV_REDIRECT is unset|outside production/i,
    cause: 'This backend is not running with NODE_ENV=production, so the dev mail guard blocks every mail.',
    fix: "Check `pm2 env <id> | grep NODE_ENV`. Fix: cd ~/app/deploy && pm2 startOrReload ecosystem.config.js --update-env && pm2 save.",
  },
  {
    key: 'smtp-login-rejected',
    test: /EAUTH|\b535\b|Invalid login|Username and Password not accepted|BadCredentials/i,
    cause: 'Gmail rejected the SMTP login: the App Password is wrong or was revoked, or 2-Step Verification was turned off on the sender account.',
    fix: 'Create a new App Password for the sender and enter it in Admin → System Settings → Email.',
  },
  {
    key: 'smtp-daily-limit',
    test: /5\.4\.5|Daily user sending|sending limit|quota exceeded/i,
    cause: 'Gmail daily sending limit reached (about 500 mails a day for a Gmail account). All portals share this sender.',
    fix: 'Wait about 24 hours, then resend failed mails from Admin → Email Monitoring. A Google Workspace sender has a higher limit.',
  },
  {
    key: 'mongodb-down',
    test: /MongoServerSelectionError|MongoNetworkError|MongoNotConnected|Topology is closed|ECONNREFUSED[^\n]*:2701\d/i,
    cause: 'MongoDB is not reachable: mongod is stopped, restarting or overloaded.',
    fix: "On the server: mongosh --port 27018 --eval 'db.runCommand({ping:1})'. If it is down: mongod --config ~/mongo/mongod.conf.",
  },
  {
    key: 'mongodb-login-rejected',
    test: /Authentication failed|bad auth/i,
    cause: 'MongoDB rejected the user or password in MONGODB_URI.',
    fix: 'Check MONGODB_URI in this backend’s .env against the database user.',
  },
  {
    key: 'mongodb-not-replica-set',
    test: /only supported on replica sets|\$changeStream stage/i,
    cause: 'MongoDB is not running as replica set rs0. Change streams (live updates) and student signup need it.',
    fix: 'Start mongod with replication.replSetName: rs0 in ~/mongo/mongod.conf (see deploy/MONGODB_SELFHOSTED.md).',
  },
  {
    key: 'atlas-tls-flake',
    test: /SSL alert number 80|tlsv1 alert/i,
    cause: 'TLS handshake to MongoDB Atlas failed. Seen on the free dev cluster; retried automatically.',
    fix: 'Development only. If it persists, check the Atlas network access list and the internet connection.',
  },
  {
    key: 'dns-bypass-active',
    test: /DNS-over-HTTPS/i,
    cause: 'Not a failure: mail is still being sent. The server’s own DNS (127.0.0.53) still cannot find smtp.gmail.com, so the portal looked the address up through DNS-over-HTTPS and connected by IP (the workaround added on 27 Nov 2026). It is logged once each time the mail connection is set up, e.g. after a deploy or a settings change.',
    fix: "Nothing to do for mail. Ask IT to fix the server's DNS; once it works (getent hosts smtp.gmail.com answers) this stops appearing.",
  },
  {
    key: 'dns-failure',
    test: /EAI_AGAIN|ENOTFOUND|getaddrinfo/i,
    cause: 'The server could not turn a host name into an address (DNS). The production VM’s DNS (127.0.0.53) has failed before; on 27 Nov 2026 it stopped all mail.',
    fix: "Mail falls back to DNS-over-HTTPS by itself (look for via dns-over-https in the logs). Check: getent hosts smtp.gmail.com. Ask IT to fix the server's DNS.",
  },
  {
    key: 'network-unreachable',
    test: /ETIMEDOUT|ECONNREFUSED|ECONNRESET|ESOCKET|EHOSTUNREACH|ENETUNREACH|Greeting never received|Connection timeout/i,
    cause: 'A network connection failed or timed out (SMTP server, MongoDB or another service).',
    fix: 'Check outbound access from the server, e.g. timeout 6 bash -c "</dev/tcp/smtp.gmail.com/587" && echo open. The college firewall may block the port.',
  },
  {
    key: 'disk-full',
    test: /ENOSPC|no space left/i,
    cause: 'The disk is full.',
    fix: 'df -h ~ ; clear old files in ~/backups or the PM2 logs (pm2 flush).',
  },
  {
    key: 'out-of-memory',
    test: /heap out of memory|ENOMEM|JavaScript heap/i,
    cause: 'The process ran out of memory.',
    fix: 'pm2 status / free -h. PM2 restarts it on its own (max_memory_restart in ecosystem.config.js).',
  },
  {
    key: 'file-permission',
    test: /EACCES|EPERM/i,
    cause: 'The process may not read or write a file or folder (permissions).',
    fix: 'Check the owner of the path in the detail; everything under ~/app should belong to devops.',
  },
  {
    key: 'duplicate-record',
    test: /E11000/,
    cause: 'A unique index refused a duplicate (a double submit, or an id or email that already exists).',
    fix: 'Usually harmless; the detail shows which index.',
  },
];

export function explain(text: string): KnownCause | null {
  return KNOWN_CAUSES.find((c) => c.test.test(text)) ?? null;
}

const REPEAT_WINDOW_MS = 10 * 60 * 1000;
const RETENTION_DAYS = parseInt(process.env.PROBLEM_LOG_RETENTION_DAYS ?? '180', 10) || 180;
const MAX_PENDING = 200;
const ENABLED = process.env.NODE_ENV === 'production' || process.env.PROBLEMS_LOG === 'on';
// PM2 exports the app name as `name`.
const SOURCE = process.env.PROBLEMS_LOG_SOURCE || process.env.name || `${path.basename(path.resolve(process.cwd(), '..'))}-backend`;

/** The useful part of a log call's metadata, as one short line. */
function detailOf(meta: Record<string, unknown> | undefined): string {
  if (!meta) return '';
  const parts: string[] = [];
  const err = (meta.err ?? meta.error) as unknown;
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code;
    parts.push(`error=${err.message}${code ? ` (code ${String(code)})` : ''}`);
  } else if (err && typeof err === 'object') {
    const e = err as { message?: unknown; code?: unknown };
    parts.push(`error=${String(e.message ?? JSON.stringify(err))}${e.code ? ` (code ${String(e.code)})` : ''}`);
  } else if (err) {
    parts.push(`error=${String(err)}`);
  }
  for (const k of ['code', 'path', 'template', 'to', 'host', 'attempt']) {
    if (meta[k] !== undefined && meta[k] !== null && meta[k] !== '') parts.push(`${k}=${String(meta[k])}`);
  }
  return parts.join('; ').slice(0, 600);
}

type Op = { kind: 'insert'; doc: Record<string, unknown> } | { kind: 'repeat'; id: string; at: string; detail: string };
const pending: Op[] = [];
let flushing = false;

function connectedDb() {
  return mongoose.connection.readyState === 1 ? mongoose.connection.db : undefined;
}

/** Write queued entries, in order, once MongoDB answers. */
async function flush(): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    while (pending.length) {
      const db = connectedDb();
      if (!db) return;
      const op = pending[0];
      const col = db.collection('problemLogs');
      if (op.kind === 'insert') await col.insertOne(op.doc);
      else await col.updateOne({ id: op.id }, { $inc: { count: 1 }, $set: { lastAt: op.at, lastDetail: op.detail } });
      pending.shift();
    }
  } catch {
    /* try again on the next entry or reconnect */
  } finally {
    flushing = false;
  }
}

function enqueue(op: Op): void {
  pending.push(op);
  if (pending.length > MAX_PENDING) pending.shift();
  void flush();
}

let hooked = false;
function hookReconnect(): void {
  if (hooked) return;
  hooked = true;
  mongoose.connection.on('connected', () => void flush());
  mongoose.connection.on('reconnected', () => void flush());
}

const recent = new Map<string, { id: string; at: number }>();

/** Record one warning or error. Never throws. */
export function recordProblem(level: string, message: string, meta?: Record<string, unknown>): void {
  if (!ENABLED || (level !== 'warn' && level !== 'error')) return;
  try {
    hookReconnect();
    const detail = detailOf(meta);
    const known = explain(`${message}\n${detail}`);
    const now = Date.now();
    const at = new Date(now).toISOString();
    const signature = `${level}|${message}|${known?.key ?? ''}`;
    const seen = recent.get(signature);
    if (seen && now - seen.at < REPEAT_WINDOW_MS) {
      enqueue({ kind: 'repeat', id: seen.id, at, detail });
      return;
    }
    const id = `PRB-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`.toUpperCase();
    recent.set(signature, { id, at: now });
    if (recent.size > 500) recent.delete(recent.keys().next().value as string);
    enqueue({
      kind: 'insert',
      doc: {
        id,
        source: SOURCE,
        host: os.hostname(),
        level,
        message,
        detail,
        causeKey: known?.key ?? null,
        cause: known?.cause ?? null,
        fix: known?.fix ?? null,
        count: 1,
        firstAt: at,
        lastAt: at,
        expireAt: new Date(now + RETENTION_DAYS * 24 * 60 * 60 * 1000),
      },
    });
  } catch {
    /* never throw from logging */
  }
}
