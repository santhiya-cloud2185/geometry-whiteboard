import type { NextFunction, Request, Response } from 'express';
import type { ApiErrorResponse } from '@geometry-whiteboard/shared';
import { getAuthConfig, SESSION_COOKIE_NAME } from '../config/auth';
import { getSessionUser } from '../services/sessionStore';

/**
 * Express middleware that requires a valid authenticated session cookie.
 */
export function requireAuth(
  req: Request,
  res: Response<ApiErrorResponse>,
  next: NextFunction
): void {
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
  const user = getSessionUser(sessionId, sessionSecret);
  if (!user) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Session is invalid or expired.',
      statusCode: 401,
    });
    return;
  }

  (req as Request & { user?: typeof user }).user = user;
  next();
}
