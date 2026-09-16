import { Router } from 'express';
import {
  analyticsQuerySchema,
  auditQuerySchema,
  emailQuerySchema,
  notificationQuerySchema,
  paramsWithId,
  reportQuerySchema,
  securityQuerySchema,
  updateSettingsSchema,
} from '@admin/shared';
import * as ctrl from '../controllers/monitoringController';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';

// --- Analytics ---------------------------------------------------------------
export const analyticsRouter = Router();
analyticsRouter.get('/dashboard', asyncHandler(ctrl.analyticsDashboard));
analyticsRouter.get('/applications', validate(analyticsQuerySchema, 'query'), asyncHandler(ctrl.analyticsApplications));
analyticsRouter.get('/departments', asyncHandler(ctrl.analyticsDepartments));
analyticsRouter.get('/emails', asyncHandler(ctrl.analyticsEmails));
analyticsRouter.get('/security', asyncHandler(ctrl.analyticsSecurity));

// --- Reports -----------------------------------------------------------------
export const reportRouter = Router();
reportRouter.get('/users', validate(reportQuerySchema, 'query'), asyncHandler(ctrl.reportPreview('users')));
reportRouter.get('/departments', validate(reportQuerySchema, 'query'), asyncHandler(ctrl.reportPreview('departments')));
reportRouter.get('/internships', validate(reportQuerySchema, 'query'), asyncHandler(ctrl.reportPreview('internships')));
reportRouter.get('/selections', validate(reportQuerySchema, 'query'), asyncHandler(ctrl.reportPreview('selections')));
reportRouter.get('/training', validate(reportQuerySchema, 'query'), asyncHandler(ctrl.reportPreview('training')));
reportRouter.get('/placements', validate(reportQuerySchema, 'query'), asyncHandler(ctrl.reportPreview('placements')));
reportRouter.get('/emails', validate(reportQuerySchema, 'query'), asyncHandler(ctrl.reportPreview('emails')));
reportRouter.get('/security', validate(reportQuerySchema, 'query'), asyncHandler(ctrl.reportPreview('security')));
reportRouter.get('/audit', validate(reportQuerySchema, 'query'), asyncHandler(ctrl.reportPreview('audit')));
reportRouter.get('/:type/export', validate(reportQuerySchema, 'query'), asyncHandler(ctrl.reportExport));

// --- Audit -------------------------------------------------------------------
export const auditRouter = Router();
auditRouter.get('/', validate(auditQuerySchema, 'query'), asyncHandler(ctrl.auditList));

// --- Emails ------------------------------------------------------------------
export const emailRouter = Router();
emailRouter.get('/', validate(emailQuerySchema, 'query'), asyncHandler(ctrl.emailList));
emailRouter.post('/resend/:id', validate(paramsWithId, 'params'), asyncHandler(ctrl.emailResend));
emailRouter.get('/:id', validate(paramsWithId, 'params'), asyncHandler(ctrl.emailGet));

// --- Security ----------------------------------------------------------------
export const securityRouter = Router();
securityRouter.get('/dashboard', asyncHandler(ctrl.securityDashboard));
securityRouter.get('/events', validate(securityQuerySchema, 'query'), asyncHandler(ctrl.securityEvents));
securityRouter.get('/sessions', asyncHandler(ctrl.securitySessions));
securityRouter.post('/sessions/:id/revoke', validate(paramsWithId, 'params'), asyncHandler(ctrl.revokeSession));

// --- Settings ----------------------------------------------------------------
export const settingsRouter = Router();
settingsRouter.get('/', asyncHandler(ctrl.getSettings));
settingsRouter.patch('/', validate(updateSettingsSchema), asyncHandler(ctrl.updateSettings));

// --- Notifications -----------------------------------------------------------
export const notificationRouter = Router();
notificationRouter.get('/', validate(notificationQuerySchema, 'query'), asyncHandler(ctrl.notificationList));
notificationRouter.patch('/read-all', asyncHandler(ctrl.notificationMarkAllRead));
notificationRouter.patch('/:id/read', validate(paramsWithId, 'params'), asyncHandler(ctrl.notificationMarkRead));

// --- Dashboard ---------------------------------------------------------------
export const dashboardRouter = Router();
dashboardRouter.get('/', asyncHandler(ctrl.dashboard));

// --- Trainings overview (read-only, all cells) -------------------------------
export const trainingRouter = Router();
trainingRouter.get('/', asyncHandler(ctrl.trainingsOverview));
