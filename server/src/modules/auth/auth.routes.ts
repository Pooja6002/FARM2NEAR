import { Router } from 'express';
import { changePasswordSchema, loginSchema, registerSchema } from '@farm2near/shared';
import { requireAuth } from '../../middleware/auth.js';
import { authRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  getClearRefreshCookieOptions,
  getRefreshCookieOptions,
  REFRESH_COOKIE_NAME,
} from '../../utils/jwt.js';
import {
  changePassword,
  getMe,
  loginUser,
  logoutSession,
  refreshSession,
  registerUser,
} from './auth.service.js';

export const authRouter = Router();

authRouter.post(
  '/register',
  authRateLimiter,
  validate({ body: registerSchema }),
  asyncHandler(async (req, res) => {
    const result = await registerUser(req.body, req);
    res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());
    res.status(201).json({
      success: true,
      data: { user: result.user, accessToken: result.accessToken },
    });
  }),
);

authRouter.post(
  '/login',
  authRateLimiter,
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const result = await loginUser(req.body, req);
    res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());
    res.status(200).json({
      success: true,
      data: { user: result.user, accessToken: result.accessToken },
    });
  }),
);

authRouter.post(
  '/refresh',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    try {
      const result = await refreshSession(rawRefresh, req);
      res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());
      res.status(200).json({
        success: true,
        data: { user: result.user, accessToken: result.accessToken },
      });
    } catch (err) {
      res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
      throw err;
    }
  }),
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    await logoutSession(rawRefresh);
    res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
    res.status(200).json({ success: true, data: { loggedOut: true } });
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await getMe(req.user!.id);
    res.status(200).json({ success: true, data: { user } });
  }),
);

authRouter.patch(
  '/change-password',
  requireAuth,
  validate({ body: changePasswordSchema }),
  asyncHandler(async (req, res) => {
    await changePassword(req.user!.id, req.body, req);
    res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
    res.status(200).json({
      success: true,
      data: { message: 'Password updated. Please sign in again.' },
    });
  }),
);
