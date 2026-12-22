import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Request, type Response } from 'express';
import type { ApiErrorResponse, HealthCheckResponse } from '@geometry-whiteboard/shared';
import { createAgentRouter } from './routes/agent';
import { createAuthRouter } from './routes/auth';
import { createModelsRouter } from './routes/models';
import { createWhiteboardsRouter } from './routes/whiteboards';
import { checkDatabaseHealth } from './db/pool';

/**
 * Creates and configures the Express application instance.
 */
export function createApp() {
  const app = express();
  const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:3000';

  app.use(
    cors({
      origin: clientOrigin,
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json());

  app.use('/auth', createAuthRouter());
  app.use('/api/models', createModelsRouter());
  app.use('/api/agent', createAgentRouter());
  app.use('/api/whiteboards', createWhiteboardsRouter());

  app.get('/api/health', async (_req: Request, res: Response<HealthCheckResponse & { database?: { ok: boolean } }>) => {
    const db = await checkDatabaseHealth();
    res.status(db.ok ? 200 : 503).json({
      status: db.ok ? 'ok' : 'degraded',
      service: 'geometry-whiteboard-server',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      environment: process.env.NODE_ENV || 'development',
      database: { ok: db.ok },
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