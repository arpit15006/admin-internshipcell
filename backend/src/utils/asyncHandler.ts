import type { Request, Response, NextFunction, RequestHandler } from 'express';

/**
 * Wraps async route handlers so thrown/rejected errors reach the error
 * middleware. Idempotent GET reads retry a few times on transient Atlas
 * connection blips (M0 intermittently aborts TLS handshakes with "SSL alert
 * number 80"; a fresh attempt almost always succeeds). Non-GET requests are
 * NEVER retried, to avoid double-executing a write. Retry only happens before
 * any bytes are sent (res.headersSent guard).
 */
const TRANSIENT_MSG = /SSL alert|ECONNRESET|socket hang up|connection.*clos|pool.*clear|topology.*clos/i;
const TRANSIENT_NAMES = new Set([
  'MongoNetworkError',
  'MongoPoolClearedError',
  'MongoServerSelectionError',
  'MongoNetworkTimeoutError',
]);

function isTransient(err: unknown): boolean {
  if (!err) return false;
  const e = err as { name?: string; message?: string };
  if (e.name && TRANSIENT_NAMES.has(e.name)) return true;
  return TRANSIENT_MSG.test(e.message || '');
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  async (req, res, next) => {
    const maxAttempts = req.method === 'GET' ? 3 : 1;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        await fn(req, res, next);
        return;
      } catch (err) {
        if (attempt < maxAttempts && !res.headersSent && isTransient(err)) {
          await sleep(150 * attempt);
          continue;
        }
        next(err as Error);
        return;
      }
    }
  };
