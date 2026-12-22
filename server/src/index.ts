import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

function resolveServerEnvPath(): string | undefined {
  const cwd = process.cwd();
  const baseName = path.basename(cwd).toLowerCase();

  const candidates =
    baseName === 'server'
      ? [
          path.resolve(cwd, '.env'),
          path.resolve(__dirname, '..', '.env'),
          path.resolve(cwd, 'server', '.env'),
        ]
      : [
          path.resolve(cwd, 'server', '.env'),
          path.resolve(__dirname, '..', '.env'),
          path.resolve(cwd, '.env'),
        ];

  return candidates.find((candidate) => fs.existsSync(candidate));
}

async function startServer(): Promise<void> {
  const serverEnvPath = resolveServerEnvPath();
  const envFileExists = Boolean(serverEnvPath && fs.existsSync(serverEnvPath));
  if (serverEnvPath) {
    dotenv.config({ path: serverEnvPath });
  }

  console.log('[env-diagnostics]', {
    resolvedEnvPath: serverEnvPath ?? null,
    envFileExists,
    geminiApiKeyConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  });

  const { createApp } = await import('./app.js');
  const { closeDatabasePool } = await import('./db/pool.js');

  const port = Number(process.env.PORT) || 4000;
  const app = createApp();

  const server = app.listen(port, () => {
    console.log(`Geometry Whiteboard server listening on http://localhost:${port}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[server] Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await closeDatabasePool();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void startServer();