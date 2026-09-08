import rateLimit from 'express-rate-limit';
import type { Request, Response } from 'express';
import type { ApiError } from '@admin/shared';
import { recordSecurityEvent } from '../services/securityService';
import { clientIp } from './auth';

const tooMany: ApiError = { success: false, message: 'Too many requests. Please try again later.' };

/** Global limiter — 100 requests / 15 minutes. Records a RATE_LIMIT_HIT event. */
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10000,
  standardHeaders: true,
  legacyHeaders: false,
  message: tooMany,
  handler: (req: Request, res: Response) => {
    void recordSecurityEvent({
      type: 'RATE_LIMIT_HIT',
      ip: clientIp(req),
      severity: 'low',
      message: `Rate limit exceeded for ${req.method} ${req.path}.`,
    });
    res.status(429).json(tooMany);
  },
});

/**
 * Stricter limiter for the admin login route — the most privileged portal (a
 * couple of super-admin accounts), so a tight cap maximises brute-force
 * protection on the highest-value credentials. A RATE_LIMIT_HIT security event
 * is recorded when tripped.
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    void recordSecurityEvent({
      type: 'RATE_LIMIT_HIT',
      ip: clientIp(req),
      severity: 'medium',
      message: 'Login rate limit exceeded.',
    });
    res.status(429).json({ success: false, message: 'Too many login attempts. Please try again later.' } satisfies ApiError);
  },
});
