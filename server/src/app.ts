import cors from 'cors';
import express, { type Request, type Response } from 'express';
import type { ApiErrorResponse, HealthCheckResponse } from '@geometry-whiteboard/shared';

/**
 * Creates and configures the Express application instance.
 */
export function createApp() {
  const app = express();
  const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:3000';

  app.use(
    cors({
      origin: clientOrigin,
    })
  );
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response<HealthCheckResponse>) => {
    res.status(200).json({
      status: 'ok',
      service: 'geometry-whiteboard-server',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      environment: process.env.NODE_ENV || 'development',
    });
  });

  app.use((_req: Request, res: Response<ApiErrorResponse>) => {
    res.status(404).json({
      error: 'Not Found',
      message: 'The requested endpoint does not exist.',
      statusCode: 404,
    });
  });

  return app;
}
