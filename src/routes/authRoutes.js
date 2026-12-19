import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  register,
  login,
  demoLogin,
  logout,
  getMe,
  getInfraStatus,
  getSocialProvidersStatus,
  completeOnboarding,
  updateProfile,
  changePassword,
  deleteAccount,
} from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { success: false, message: 'Too many authentication attempts, please try again later.' },
});

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/demo', authLimiter, demoLogin);
router.post('/logout', logout);
router.get('/providers', getSocialProvidersStatus);
router.get('/me', protect, getMe);
router.get('/infra-status', protect, getInfraStatus);
router.post('/onboarding', protect, completeOnboarding);
router.patch('/me', protect, updateProfile);
router.post('/change-password', protect, changePassword);
router.delete('/me', protect, deleteAccount);

export default router;
