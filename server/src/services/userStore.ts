import crypto from 'node:crypto';
import type { AuthenticatedUser } from './sessionStore';

export interface LocalUserRecord {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  emailVerified: boolean;
  createdAt: number;
}

interface TokenRecord {
  email: string;
  expiresAt: number;
}

const usersByEmail = new Map<string, LocalUserRecord>();
const verificationTokens = new Map<string, TokenRecord>();
const passwordResetTokens = new Map<string, TokenRecord>();

const TOKEN_TTL_MS = 1000 * 60 * 30; // 30 minutes

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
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

export function toAuthenticatedUser(record: LocalUserRecord): AuthenticatedUser {
  return {
    id: record.id,
    email: record.email,
    name: record.name,
    emailVerified: record.emailVerified,
  };
}

export function registerLocalUser(
  email: string,
  password: string,
  name?: string
): { user: LocalUserRecord; verificationToken: string } {
  const normalized = normalizeEmail(email);
  if (usersByEmail.has(normalized)) {
    throw new Error('An account with this email already exists.');
  }

  const record: LocalUserRecord = {
    id: `local_${crypto.randomUUID()}`,
    email: normalized,
    name: name?.trim() || normalized.split('@')[0] || 'User',
    passwordHash: hashPassword(password),
    emailVerified: false,
    createdAt: Date.now(),
  };

  usersByEmail.set(normalized, record);

  const verificationToken = crypto.randomBytes(24).toString('hex');
  verificationTokens.set(verificationToken, {
    email: normalized,
    expiresAt: Date.now() + TOKEN_TTL_MS,
  });

  return { user: record, verificationToken };
}

export function verifyLocalUserEmail(token: string): LocalUserRecord | null {
  const record = verificationTokens.get(token);
  if (!record) return null;

  verificationTokens.delete(token);
  if (Date.now() > record.expiresAt) return null;

  const user = usersByEmail.get(record.email);
  if (!user) return null;

  user.emailVerified = true;
  return user;
}

export function authenticateLocalUser(
  email: string,
  password: string
): { user: LocalUserRecord } | { error: string; statusCode: number } {
  const normalized = normalizeEmail(email);
  const user = usersByEmail.get(normalized);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return { error: 'Invalid email or password.', statusCode: 401 };
  }

  if (!user.emailVerified) {
    return {
      error: 'Please verify your email address before signing in.',
      statusCode: 403,
    };
  }

  return { user };
}

export function createPasswordResetToken(email: string): string | null {
  const normalized = normalizeEmail(email);
  if (!usersByEmail.has(normalized)) {
    return null;
  }

  const token = crypto.randomBytes(24).toString('hex');
  passwordResetTokens.set(token, {
    email: normalized,
    expiresAt: Date.now() + TOKEN_TTL_MS,
  });
  return token;
}

export function resetLocalUserPassword(
  token: string,
  newPassword: string
): boolean {
  const record = passwordResetTokens.get(token);
  if (!record) return false;

  passwordResetTokens.delete(token);
  if (Date.now() > record.expiresAt) return false;

  const user = usersByEmail.get(record.email);
  if (!user) return false;

  user.passwordHash = hashPassword(newPassword);
  return true;
}
