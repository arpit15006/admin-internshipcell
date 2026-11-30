import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { globalLimiter } from './middleware/rateLimit';
import { csrfGuard } from './middleware/csrf';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import apiRoutes from './routes';
import { invalidateApplications } from './repositories/mongo/systemRepos';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: env.frontendOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  // The dashboard's shared applications copy (repositories/mongo/systemRepos)
  // must not outlive a write made here: drop it when a write request starts
  // and again when it ends.
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      invalidateApplications();
      res.on('finish', invalidateApplications);
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ success: true, data: { status: 'ok' } });
  });

  // Reject cross-site state-changing requests before any handler runs. Without
  // this, a cross-site form can reach POST /api/users and mint an admin.
  app.use('/api', csrfGuard);

  app.use('/api', globalLimiter);
  app.use('/api', apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
