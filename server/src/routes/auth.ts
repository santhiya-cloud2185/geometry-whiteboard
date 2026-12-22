import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { OAuth2Client } from 'google-auth-library';
import type { ApiErrorResponse } from '@geometry-whiteboard/shared';
import {
  getAuthConfig,
  OAUTH_STATE_COOKIE_NAME,
  OAUTH_STATE_TTL_MS,
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
} from '../config/auth';
import { createSession, deleteSession, getSessionUser } from '../services/sessionStore';
import {
  authenticateLocalUser,
  createPasswordResetToken,
  registerLocalUser,
  resetLocalUserPassword,
  toAuthenticatedUser,
  upsertGoogleUser,
  verifyLocalUserEmail,
} from '../services/userStore';

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Creates the Express router for Google OAuth and session authentication endpoints.
 */
export function createAuthRouter(): Router {
  const router = Router();

  router.get('/google/login', (req: Request, res: Response) => {
    try {
      const config = getAuthConfig();
      const redirectUrl = new URL(config.googleRedirectUri);
      if (req.hostname && req.hostname !== redirectUrl.hostname) {
        res.redirect(`${redirectUrl.origin}${req.originalUrl}`);
        return;
      }

      const oauth2Client = new OAuth2Client(
        config.googleClientId,
        config.googleClientSecret,
        config.googleRedirectUri
      );

      const state = crypto.randomBytes(24).toString('hex');

      res.cookie(OAUTH_STATE_COOKIE_NAME, state, {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.isProduction,
        maxAge: OAUTH_STATE_TTL_MS,
        path: '/auth/google/callback',
      });

      const authUrl = oauth2Client.generateAuthUrl({
        access_type: 'online',
        scope: ['openid', 'email', 'profile'],
        state,
        prompt: 'select_account',
      });

      res.redirect(authUrl);
    } catch (err) {
      console.error('OAuth login initialization failed:', err);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Authentication service is not properly configured.',
        statusCode: 500,
      } satisfies ApiErrorResponse);
    }
  });

  router.get('/google/callback', async (req: Request, res: Response) => {
    try {
      const config = getAuthConfig();

      const oauthError = typeof req.query.error === 'string' ? req.query.error : null;
      if (oauthError) {
        res.clearCookie(OAUTH_STATE_COOKIE_NAME, { path: '/auth/google/callback' });
        res.status(401).json({
          error: 'Unauthorized',
          message: 'Google authentication was cancelled or denied.',
          statusCode: 401,
        } satisfies ApiErrorResponse);
        return;
      }

      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const returnedState = typeof req.query.state === 'string' ? req.query.state : '';
      const expectedState =
        typeof req.cookies?.[OAUTH_STATE_COOKIE_NAME] === 'string'
          ? req.cookies[OAUTH_STATE_COOKIE_NAME]
          : '';

      res.clearCookie(OAUTH_STATE_COOKIE_NAME, { path: '/auth/google/callback' });

      if (!code || !returnedState || !expectedState || !safeTimingEqual(returnedState, expectedState)) {
        res.status(400).json({
          error: 'Bad Request',
          message: 'Invalid OAuth state or authorization code.',
          statusCode: 400,
        } satisfies ApiErrorResponse);
        return;
      }

      const oauth2Client = new OAuth2Client(
        config.googleClientId,
        config.googleClientSecret,
        config.googleRedirectUri
      );

      const { tokens } = await oauth2Client.getToken(code);
      if (!tokens.id_token) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'Google did not return an identity token.',
          statusCode: 401,
        } satisfies ApiErrorResponse);
        return;
      }

      const ticket = await oauth2Client.verifyIdToken({
        idToken: tokens.id_token,
        audience: config.googleClientId,
      });

      const payload = ticket.getPayload();
      if (!payload || !payload.sub || !payload.email) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'Unable to verify Google user identity.',
          statusCode: 401,
        } satisfies ApiErrorResponse);
        return;
      }

      const googleUser = await upsertGoogleUser({
        id: payload.sub,
        email: payload.email,
        name: payload.name || payload.email,
        picture: payload.picture,
        emailVerified: Boolean(payload.email_verified),
      });

      const sessionToken = await createSession(googleUser, config.sessionSecret);

      res.cookie(SESSION_COOKIE_NAME, sessionToken, {
        httpOnly: true,
        sameSite: config.isProduction ? 'none' : 'lax',
        secure: config.isProduction,
        maxAge: SESSION_TTL_MS,
        path: '/',
      });

      res.redirect(config.frontendUrl);
    } catch (err) {
      console.error('OAuth callback failed:', err);
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Failed to complete Google authentication.',
        statusCode: 401,
      } satisfies ApiErrorResponse);
    }
  });

  router.get('/me', async (req: Request, res: Response) => {
    try {
      const config = getAuthConfig();
      const sessionToken =
        typeof req.cookies?.[SESSION_COOKIE_NAME] === 'string'
          ? req.cookies[SESSION_COOKIE_NAME]
          : undefined;

      const user = await getSessionUser(sessionToken, config.sessionSecret);
      if (!user) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'Not authenticated.',
          statusCode: 401,
        } satisfies ApiErrorResponse);
        return;
      }

      res.status(200).json({ user });
    } catch (err) {
      console.error('Auth session lookup failed:', err);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Authentication service is not properly configured.',
        statusCode: 500,
      } satisfies ApiErrorResponse);
    }
  });

  router.post('/logout', async (req: Request, res: Response) => {
    try {
      const config = getAuthConfig();
      const sessionToken =
        typeof req.cookies?.[SESSION_COOKIE_NAME] === 'string'
          ? req.cookies[SESSION_COOKIE_NAME]
          : undefined;

      await deleteSession(sessionToken, config.sessionSecret);

      res.clearCookie(SESSION_COOKIE_NAME, {
        httpOnly: true,
        sameSite: config.isProduction ? 'none' : 'lax',
        secure: config.isProduction,
        path: '/',
      });

      res.status(200).json({ success: true });
    } catch (err) {
      console.error('Logout failed:', err);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to log out.',
        statusCode: 500,
      } satisfies ApiErrorResponse);
    }
  });

  router.post('/register', async (req: Request, res: Response) => {
    const { email, password, name } = (req.body ?? {}) as {
      email?: unknown;
      password?: unknown;
      name?: unknown;
    };

    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Please enter a valid email address.',
        statusCode: 400,
      } satisfies ApiErrorResponse);
      return;
    }

    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Password must be at least 8 characters long.',
        statusCode: 400,
      } satisfies ApiErrorResponse);
      return;
    }

    try {
      const { verificationToken } = await registerLocalUser(
        email,
        password,
        typeof name === 'string' ? name : undefined
      );
      res.status(201).json({
        message: 'Account created. Please verify your email to continue.',
        verificationToken,
      });
    } catch (err) {
      res.status(409).json({
        error: 'Conflict',
        message:
          err instanceof Error ? err.message : 'Unable to register account.',
        statusCode: 409,
      } satisfies ApiErrorResponse);
    }
  });

  router.post('/verify-email', async (req: Request, res: Response) => {
    const { token } = (req.body ?? {}) as { token?: unknown };
    if (typeof token !== 'string' || !token.trim()) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Verification token is required.',
        statusCode: 400,
      } satisfies ApiErrorResponse);
      return;
    }

    const userRecord = await verifyLocalUserEmail(token.trim());
    if (!userRecord) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Invalid or expired verification token.',
        statusCode: 400,
      } satisfies ApiErrorResponse);
      return;
    }

    const config = getAuthConfig();
    const user = toAuthenticatedUser(userRecord);
    const sessionToken = await createSession(user, config.sessionSecret);
    res.cookie(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: config.isProduction ? 'none' : 'lax',
      secure: config.isProduction,
      maxAge: SESSION_TTL_MS,
      path: '/',
    });

    res.status(200).json({ user });
  });

  router.post('/login', async (req: Request, res: Response) => {
    const { email, password } = (req.body ?? {}) as {
      email?: unknown;
      password?: unknown;
    };

    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Email and password are required.',
        statusCode: 400,
      } satisfies ApiErrorResponse);
      return;
    }

    const result = await authenticateLocalUser(email, password);
    if ('error' in result) {
      res.status(result.statusCode).json({
        error: result.statusCode === 403 ? 'Forbidden' : 'Unauthorized',
        message: result.error,
        statusCode: result.statusCode,
      } satisfies ApiErrorResponse);
      return;
    }

    const config = getAuthConfig();
    const user = toAuthenticatedUser(result.user);
    const sessionToken = await createSession(user, config.sessionSecret);
    res.cookie(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: config.isProduction ? 'none' : 'lax',
      secure: config.isProduction,
      maxAge: SESSION_TTL_MS,
      path: '/',
    });

    res.status(200).json({ user });
  });

  router.post('/forgot-password', async (req: Request, res: Response) => {
    const { email } = (req.body ?? {}) as { email?: unknown };
    if (typeof email !== 'string' || !email.trim()) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Email is required.',
        statusCode: 400,
      } satisfies ApiErrorResponse);
      return;
    }

    const resetToken = await createPasswordResetToken(email);
    res.status(200).json({
      message:
        'If an account exists for this email, a password reset token has been generated.',
      ...(resetToken ? { resetToken } : {}),
    });
  });

  router.post('/reset-password', async (req: Request, res: Response) => {
    const { token, password } = (req.body ?? {}) as {
      token?: unknown;
      password?: unknown;
    };

    if (typeof token !== 'string' || !token.trim()) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Reset token is required.',
        statusCode: 400,
      } satisfies ApiErrorResponse);
      return;
    }

    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'New password must be at least 8 characters long.',
        statusCode: 400,
      } satisfies ApiErrorResponse);
      return;
    }

    const ok = await resetLocalUserPassword(token.trim(), password);
    if (!ok) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Invalid or expired password reset token.',
        statusCode: 400,
      } satisfies ApiErrorResponse);
      return;
    }

    res.status(200).json({ message: 'Password has been reset successfully.' });
  });

  return router;
}
