import { Router } from 'express';
import { changePasswordSchema, loginSchema } from '@admin/shared';
import * as ctrl from '../controllers/authController';
import { stopImpersonating } from '../controllers/userController';
import { validate } from '../middleware/validate';
import { requireAuth, requireRole } from '../middleware/auth';
import { authLimiter } from '../middleware/rateLimit';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();
router.post('/login', authLimiter, validate(loginSchema), asyncHandler(ctrl.login));
router.post('/refresh', asyncHandler(ctrl.refresh));
router.post('/logout', requireAuth, requireRole('admin'), asyncHandler(ctrl.logout));
router.get('/me', requireAuth, asyncHandler(ctrl.me));
router.post('/stop-impersonating', requireAuth, asyncHandler(stopImpersonating));
router.post('/change-password', requireAuth, requireRole('admin'), validate(changePasswordSchema), asyncHandler(ctrl.changePassword));
export default router;
