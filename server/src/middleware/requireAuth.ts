import type { NextFunction, Request, Response } from 'express';
import type { ApiErrorResponse } from '@geometry-whiteboard/shared';
import { getAuthConfig, SESSION_COOKIE_NAME } from '../config/auth';
import { getSessionUser, type AuthenticatedUser } from '../services/sessionStore';

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

/**
 * Express middleware that requires a valid authenticated session cookie.
 */
export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response<ApiErrorResponse>,
  next: NextFunction
): Promise<void> {
  try {
    const sessionId = req.cookies?.[SESSION_COOKIE_NAME];
    if (typeof sessionId !== 'string' || !sessionId) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication is required to access this endpoint.',
        statusCode: 401,
      });
      return;
    }

    const { sessionSecret } = getAuthConfig();
    const user = await getSessionUser(sessionId, sessionSecret);
    if (!user) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Session is invalid or expired.',
        statusCode: 401,
      });
      return;
    }

    req.user = user;
    next();
  } catch (err) {
    console.error('Authentication middleware error:', err);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Authentication service is unavailable.',
      statusCode: 500,
    });
  }
}
