import path from 'path';
import fs from 'fs';
import winston from 'winston';
import { env } from './env';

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
    new winston.transports.File({ filename: path.join(logDir, 'combined.log') }),
  ],
});

if (!env.isProd) {
  logger.add(
    new winston.transports.Console({
      format: winston.format.combine(winston.format.colorize(), winston.format.simple()),
    }),
  );
}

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
