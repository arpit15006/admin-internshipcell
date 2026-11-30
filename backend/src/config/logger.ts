import path from 'path';
import fs from 'fs';
import { Writable } from 'stream';
import winston from 'winston';
import { env } from './env';
import { recordProblem } from '../utils/problemLog';

const logDir = path.resolve(process.cwd(), 'logs');
if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });

const baseFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json(),
);

export const logger = winston.createLogger({
  level: env.isProd ? 'info' : 'debug',
  format: baseFormat,
  transports: [
    new winston.transports.File({ filename: path.join(logDir, 'error.log'), level: 'error' }),
    new winston.transports.File({
      filename: path.join(logDir, 'combined.log'),
      maxsize: 10 * 1024 * 1024,
      maxFiles: 5,
      tailable: true,
    }),
  ],
});

// Console transport is added in EVERY environment. In production the process
// is supervised (PM2) or containerised (Render), and BOTH capture stdout — a
// file on an ephemeral disk is not readable after a redeploy, which used to
// leave production incidents completely undebuggable. Files stay as the
// on-VPS copy, with rotation so they cannot fill the disk.
logger.add(
  new winston.transports.Console({
    format: env.isProd
      ? baseFormat // structured JSON for log aggregation
      : winston.format.combine(winston.format.colorize(), winston.format.simple()),
  }),
);

// Every warning and error also goes to the shared problem log (Admin →
// Problem Log), with the likely cause when it is a known one.
logger.add(
  new winston.transports.Stream({
    level: 'warn',
    stream: new Writable({
      objectMode: true,
      write(info: Record<string, unknown>, _enc, done) {
        const { level, message, timestamp: _t, ...meta } = info;
        recordProblem(String(level), String(message), meta);
        done();
      },
    }),
  }),
);

/** Append-only audit logger -> audit.log */
export const auditLogger = winston.createLogger({
  level: 'info',
  format: baseFormat,
  transports: [new winston.transports.File({ filename: path.join(logDir, 'audit.log') })],
});

/** Dedicated security logger -> security.log (PRD requirement) */
export const securityLogger = winston.createLogger({
  level: 'info',
  format: baseFormat,
  transports: [new winston.transports.File({ filename: path.join(logDir, 'security.log') })],
});
