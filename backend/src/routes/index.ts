import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth';
import authRoutes from './authRoutes';
import userRoutes from './userRoutes';
import { cellRouter, departmentRouter } from './orgRoutes';
import { studentRouter, internshipRouter } from './rosterRoutes';
import {
  analyticsRouter,
  auditRouter,
  dashboardRouter,
  emailRouter,
  notificationRouter,
  reportRouter,
  securityRouter,
  settingsRouter,
} from './monitoringRoutes';

const router = Router();

router.use('/auth', authRoutes);

// Every other route requires an authenticated admin. Role isolation enforced here.
const protectedRouter = Router();
protectedRouter.use(requireAuth, requireRole('admin'));
protectedRouter.use('/dashboard', dashboardRouter);
protectedRouter.use('/users', userRoutes);
protectedRouter.use('/departments', departmentRouter);
protectedRouter.use('/cells', cellRouter);
protectedRouter.use('/students', studentRouter);
protectedRouter.use('/internships', internshipRouter);
protectedRouter.use('/analytics', analyticsRouter);
protectedRouter.use('/reports', reportRouter);
protectedRouter.use('/audit-logs', auditRouter);
protectedRouter.use('/emails', emailRouter);
protectedRouter.use('/security', securityRouter);
protectedRouter.use('/settings', settingsRouter);
protectedRouter.use('/notifications', notificationRouter);

router.use(protectedRouter);
export default router;
