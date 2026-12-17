export interface AuthConfig {
  googleClientId: string;
  googleClientSecret: string;
  googleRedirectUri: string;
  sessionSecret: string;
  frontendUrl: string;
  isProduction: boolean;
}

export const SESSION_COOKIE_NAME = 'gw_session';
export const OAUTH_STATE_COOKIE_NAME = 'gw_oauth_state';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Reads and validates Google OAuth and session configuration from environment variables.
 */
export function getAuthConfig(): AuthConfig {
  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
  const googleRedirectUri = process.env.GOOGLE_REDIRECT_URI?.trim() || '';
  const sessionSecret = process.env.SESSION_SECRET?.trim() || '';
  const frontendUrl = (process.env.FRONTEND_URL?.trim() || 'http://localhost:3000').replace(/\/+$/, '');

  const missing: string[] = [];
  if (!googleClientId) missing.push('GOOGLE_CLIENT_ID');
  if (!googleClientSecret) missing.push('GOOGLE_CLIENT_SECRET');
  if (!googleRedirectUri) missing.push('GOOGLE_REDIRECT_URI');
  if (!sessionSecret) missing.push('SESSION_SECRET');

  if (missing.length > 0) {
    throw new Error(`Missing required authentication environment variables: ${missing.join(', ')}`);
  }

  return {
    googleClientId,
    googleClientSecret,
    googleRedirectUri,
    sessionSecret,
    frontendUrl,
    isProduction: process.env.NODE_ENV === 'production',
  };
}
