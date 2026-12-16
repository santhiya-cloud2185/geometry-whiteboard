/**
 * Service health states returned by the backend health-check endpoint.
 */
export type HealthStatus = 'ok' | 'degraded' | 'error';

/**
 * Payload returned by GET /api/health.
 */
export interface HealthCheckResponse {
  status: HealthStatus;
  service: string;
  timestamp: string;
  uptimeSeconds: number;
  environment: string;
}

/**
 * Standard JSON error structure returned by backend API routes.
 */
export interface ApiErrorResponse {
  error: string;
  message: string;
  statusCode: number;
}
