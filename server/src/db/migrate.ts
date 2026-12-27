import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { closeDatabasePool, getPool, withTransaction } from './pool';

function loadEnvIfNeeded(): void {
  if (process.env.DATABASE_URL?.trim()) {
    return;
  }

  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), 'server', '.env'),
    path.resolve(__dirname, '..', '..', '.env'),
  ];

  const envPath = candidates.find((candidate) => fs.existsSync(candidate));
  if (envPath) {
    dotenv.config({ path: envPath });
  }
}

export async function runMigrations(): Promise<string[]> {
  loadEnvIfNeeded();
  const pool = getPool();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const migrationsDir = path.resolve(__dirname, 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  const { rows: appliedRows } = await pool.query<{ filename: string }>(
    'SELECT filename FROM schema_migrations'
  );
  const applied = new Set(appliedRows.map((row) => row.filename));
  const newlyApplied: string[] = [];

  for (const file of files) {
    if (applied.has(file)) {
      continue;
    }

    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    await withTransaction(async (client) => {
      await client.query(sql);
      await client.query(
        'INSERT INTO schema_migrations (filename) VALUES ($1)',
        [file]
      );
    });
    newlyApplied.push(file);
  }

  return newlyApplied;
}

if (require.main === module) {
  runMigrations()
    .then((applied) => {
      console.log(
        applied.length > 0
          ? `[db:migrate] Applied migrations: ${applied.join(', ')}`
          : '[db:migrate] Database schema is up to date.'
      );
    })
    .catch((err) => {
      console.error('[db:migrate] Migration failed:', err);
      process.exitCode = 1;
    })
    .finally(() => closeDatabasePool());
}
