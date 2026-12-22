import crypto from 'node:crypto';
import { SESSION_TTL_MS } from '../config/auth';
import { query } from '../db/pool';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  picture?: string;
  emailVerified: boolean;
}

interface SessionUserRow {
  id: string;
  email: string;
  name: string;
  picture: string | null;
  email_verified: boolean;
  expires_at: Date;
}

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
 * Creates a new server-side session in PostgreSQL and returns its signed cookie token.
 */
export async function createSession(
  user: AuthenticatedUser,
  secret: string
): Promise<string> {
  const sessionId = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await query(
    `INSERT INTO sessions (id, user_id, expires_at)
     VALUES ($1, $2, $3)`,
    [sessionId, user.id, expiresAt]
  );

  return signSessionId(sessionId, secret);
}

/**
 * Retrieves the authenticated user for a signed session token, or null if invalid/expired.
 */
export async function getSessionUser(
  signedToken: string | undefined,
  secret: string
): Promise<AuthenticatedUser | null> {
  if (!signedToken) {
    return null;
  }

  const sessionId = verifySignedSessionId(signedToken, secret);
  if (!sessionId) {
    return null;
  }

  const { rows } = await query<SessionUserRow>(
    `SELECT u.id, u.email, u.name, u.picture, u.email_verified, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.id = $1`,
    [sessionId]
  );

  const row = rows[0];
  if (!row) {
    return null;
  }

  if (row.expires_at.getTime() < Date.now()) {
    await query('DELETE FROM sessions WHERE id = $1', [sessionId]);
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    picture: row.picture ?? undefined,
    emailVerified: row.email_verified,
  };
}

/**
 * Invalidates a server-side session in PostgreSQL if the signed token is valid.
 */
export async function deleteSession(
  signedToken: string | undefined,
  secret: string
): Promise<void> {
  if (!signedToken) {
    return;
  }

  const sessionId = verifySignedSessionId(signedToken, secret);
  if (sessionId) {
    await query('DELETE FROM sessions WHERE id = $1', [sessionId]);
  }
}
