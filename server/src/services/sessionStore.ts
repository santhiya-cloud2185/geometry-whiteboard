import crypto from 'node:crypto';
import { SESSION_TTL_MS } from '../config/auth';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  picture?: string;
  emailVerified: boolean;
}

interface SessionRecord {
  user: AuthenticatedUser;
  createdAt: number;
  expiresAt: number;
}

const sessions = new Map<string, SessionRecord>();

function signSessionId(sessionId: string, secret: string): string {
  const signature = crypto.createHmac('sha256', secret).update(sessionId).digest('hex');
  return `${sessionId}.${signature}`;
}

function verifySignedSessionId(signedToken: string, secret: string): string | null {
  const dotIndex = signedToken.indexOf('.');
  if (dotIndex <= 0) {
    return null;
  }

  const sessionId = signedToken.slice(0, dotIndex);
  const providedSig = signedToken.slice(dotIndex + 1);
  const expectedSig = crypto.createHmac('sha256', secret).update(sessionId).digest('hex');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }

  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  return sessionId;
}

/**
 * Creates a new server-side session and returns its signed cookie token.
 */
export function createSession(user: AuthenticatedUser, secret: string): string {
  const sessionId = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  sessions.set(sessionId, {
    user,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  });
  return signSessionId(sessionId, secret);
}

/**
 * Retrieves the authenticated user for a signed session token, or null if invalid/expired.
 */
export function getSessionUser(signedToken: string | undefined, secret: string): AuthenticatedUser | null {
  if (!signedToken) {
    return null;
  }

  const sessionId = verifySignedSessionId(signedToken, secret);
  if (!sessionId) {
    return null;
  }

  const record = sessions.get(sessionId);
  if (!record) {
    return null;
  }

  if (Date.now() > record.expiresAt) {
    sessions.delete(sessionId);
    return null;
  }

  return record.user;
}

/**
 * Invalidates a server-side session if the signed token is valid.
 */
export function deleteSession(signedToken: string | undefined, secret: string): void {
  if (!signedToken) {
    return;
  }

  const sessionId = verifySignedSessionId(signedToken, secret);
  if (sessionId) {
    sessions.delete(sessionId);
  }
}
