import crypto from 'node:crypto';
import { query, withTransaction } from '../db/pool';
import type { AuthenticatedUser } from './sessionStore';

export interface LocalUserRecord {
  id: string;
  email: string;
  name: string;
  passwordHash: string | null;
  picture?: string;
  emailVerified: boolean;
  authProvider: string;
  createdAt: number;
}

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string | null;
  picture: string | null;
  email_verified: boolean;
  auth_provider: string;
  created_at: Date;
}

const TOKEN_TTL_MS = 1000 * 60 * 30; // 30 minutes

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derivedKey}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derivedBuf.length !== expectedBuf.length) return false;

  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

function mapUserRow(row: UserRow): LocalUserRecord {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: row.password_hash,
    picture: row.picture ?? undefined,
    emailVerified: row.email_verified,
    authProvider: row.auth_provider,
    createdAt: row.created_at.getTime(),
  };
}

export function toAuthenticatedUser(record: LocalUserRecord): AuthenticatedUser {
  return {
    id: record.id,
    email: record.email,
    name: record.name,
    picture: record.picture,
    emailVerified: record.emailVerified,
  };
}

export async function upsertGoogleUser(input: {
  id: string;
  email: string;
  name: string;
  picture?: string;
  emailVerified: boolean;
}): Promise<AuthenticatedUser> {
  const normalized = normalizeEmail(input.email);
  const { rows } = await query<UserRow>(
    `INSERT INTO users (id, email, name, picture, email_verified, auth_provider)
     VALUES ($1, $2, $3, $4, $5, 'google')
     ON CONFLICT (email) DO UPDATE SET
       name = EXCLUDED.name,
       picture = COALESCE(EXCLUDED.picture, users.picture),
       email_verified = users.email_verified OR EXCLUDED.email_verified,
       updated_at = NOW()
     RETURNING id, email, name, password_hash, picture, email_verified, auth_provider, created_at`,
    [input.id, normalized, input.name, input.picture ?? null, input.emailVerified]
  );

  if (!rows[0]) {
    throw new Error('Failed to upsert Google user.');
  }
  return toAuthenticatedUser(mapUserRow(rows[0]));
}

export async function registerLocalUser(
  email: string,
  password: string,
  name?: string
): Promise<{ user: LocalUserRecord; verificationToken: string }> {
  const normalized = normalizeEmail(email);
  const id = `local_${crypto.randomUUID()}`;
  const displayName = name?.trim() || normalized.split('@')[0] || 'User';
  const passwordHash = hashPassword(password);
  const verificationToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = hashToken(verificationToken);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);

  try {
    const user = await withTransaction(async (client) => {
      const { rows } = await client.query<UserRow>(
        `INSERT INTO users (id, email, name, password_hash, email_verified, auth_provider)
         VALUES ($1, $2, $3, $4, FALSE, 'local')
         RETURNING id, email, name, password_hash, picture, email_verified, auth_provider, created_at`,
        [id, normalized, displayName, passwordHash]
      );

      await client.query(
        `INSERT INTO email_verification_tokens (token_hash, user_id, expires_at)
         VALUES ($1, $2, $3)`,
        [tokenHash, id, expiresAt]
      );

      if (!rows[0]) {
        throw new Error('Failed to create user.');
      }
      return mapUserRow(rows[0]);
    });

    return { user, verificationToken };
  } catch (err) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: string }).code === '23505'
    ) {
      throw new Error('An account with this email already exists.');
    }
    throw err;
  }
}

export async function verifyLocalUserEmail(
  token: string
): Promise<LocalUserRecord | null> {
  const tokenHash = hashToken(token);

  return withTransaction(async (client) => {
    const { rows: tokenRows } = await client.query<{
      user_id: string;
      expires_at: Date;
    }>(
      `DELETE FROM email_verification_tokens
       WHERE token_hash = $1
       RETURNING user_id, expires_at`,
      [tokenHash]
    );

    const tokenRow = tokenRows[0];
    if (!tokenRow || tokenRow.expires_at.getTime() < Date.now()) {
      return null;
    }

    const { rows: userRows } = await client.query<UserRow>(
      `UPDATE users
       SET email_verified = TRUE, updated_at = NOW()
       WHERE id = $1
       RETURNING id, email, name, password_hash, picture, email_verified, auth_provider, created_at`,
      [tokenRow.user_id]
    );

    return userRows[0] ? mapUserRow(userRows[0]) : null;
  });
}

export async function authenticateLocalUser(
  email: string,
  password: string
): Promise<{ user: LocalUserRecord } | { error: string; statusCode: number }> {
  const normalized = normalizeEmail(email);
  const { rows } = await query<UserRow>(
    `SELECT id, email, name, password_hash, picture, email_verified, auth_provider, created_at
     FROM users
     WHERE email = $1`,
    [normalized]
  );

  const row = rows[0];
  if (!row || !row.password_hash || !verifyPassword(password, row.password_hash)) {
    return { error: 'Invalid email or password.', statusCode: 401 };
  }

  if (!row.email_verified) {
    return {
      error: 'Please verify your email address before signing in.',
      statusCode: 403,
    };
  }

  return { user: mapUserRow(row) };
}

export async function createPasswordResetToken(
  email: string
): Promise<string | null> {
  const normalized = normalizeEmail(email);
  const { rows } = await query<{ id: string }>(
    `SELECT id FROM users WHERE email = $1`,
    [normalized]
  );

  const user = rows[0];
  if (!user) {
    return null;
  }

  const token = crypto.randomBytes(24).toString('hex');
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);

  await query(
    `INSERT INTO password_reset_tokens (token_hash, user_id, expires_at)
     VALUES ($1, $2, $3)`,
    [tokenHash, user.id, expiresAt]
  );

  return token;
}

export async function resetLocalUserPassword(
  token: string,
  newPassword: string
): Promise<boolean> {
  const tokenHash = hashToken(token);
  const newHash = hashPassword(newPassword);

  return withTransaction(async (client) => {
    const { rows: tokenRows } = await client.query<{
      user_id: string;
      expires_at: Date;
    }>(
      `DELETE FROM password_reset_tokens
       WHERE token_hash = $1
       RETURNING user_id, expires_at`,
      [tokenHash]
    );

    const tokenRow = tokenRows[0];
    if (!tokenRow || tokenRow.expires_at.getTime() < Date.now()) {
      return false;
    }

    const { rowCount } = await client.query(
      `UPDATE users
       SET password_hash = $1, updated_at = NOW()
       WHERE id = $2`,
      [newHash, tokenRow.user_id]
    );

    return (rowCount ?? 0) > 0;
  });
}
