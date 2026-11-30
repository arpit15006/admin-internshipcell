import { Router } from 'express';
import { env } from '../config/env';
import { requireAuth, requireRole } from '../middleware/auth';
import authRoutes from './authRoutes';
import testRoutes from './testRoutes';
import userRoutes from './userRoutes';
import { cellRouter, departmentRouter } from './orgRoutes';
import { studentRouter, internshipRouter } from './rosterRoutes';
import { instituteRouter } from './instituteRoutes';
import { advertisementRouter } from './advertisementRoutes';
import {
  analyticsRouter,
  auditRouter,
  dashboardRouter,
  emailRouter,
  notificationRouter,
  reportRouter,
  securityRouter,
  settingsRouter,
  trainingRouter,
} from './monitoringRoutes';
import { incidentRouter, problemRouter } from './problemRoutes';

const router = Router();

router.use('/auth', authRoutes);

// DEV-ONLY: email test harness (POST /api/test/email). Never mounted in prod.
if (!env.isProd) {
  router.use('/test', testRoutes);
}

// Every other route requires an authenticated admin. Role isolation enforced here.
const protectedRouter = Router();
protectedRouter.use(requireAuth, requireRole('admin'));
protectedRouter.use('/dashboard', dashboardRouter);
protectedRouter.use('/trainings', trainingRouter);
protectedRouter.use('/users', userRoutes);
protectedRouter.use('/departments', departmentRouter);
protectedRouter.use('/cells', cellRouter);
protectedRouter.use('/institutes', instituteRouter);
protectedRouter.use('/advertisements', advertisementRouter);
protectedRouter.use('/students', studentRouter);
protectedRouter.use('/internships', internshipRouter);
protectedRouter.use('/analytics', analyticsRouter);
protectedRouter.use('/reports', reportRouter);
protectedRouter.use('/audit-logs', auditRouter);
protectedRouter.use('/emails', emailRouter);
protectedRouter.use('/security', securityRouter);
protectedRouter.use('/problems', problemRouter);
protectedRouter.use('/incidents', incidentRouter);
protectedRouter.use('/settings', settingsRouter);
protectedRouter.use('/notifications', notificationRouter);

router.use(protectedRouter);
export default router;
