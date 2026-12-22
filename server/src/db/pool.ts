import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';

let pool: Pool | null = null;

function shouldUseSsl(connectionString: string): boolean {
  if (process.env.PGSSLMODE === 'disable') {
    return false;
  }
  if (process.env.NODE_ENV === 'production') {
    return true;
  }
  return (
    connectionString.includes('render.com') ||
    connectionString.includes('sslmode=require')
  );
}

/**
 * Returns the singleton PostgreSQL connection pool, initializing it on first use.
 */
export function getPool(): Pool {
  if (pool) {
    return pool;
  }

  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is not configured.');
  }

  pool = new Pool({
    connectionString,
    ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: false } : undefined,
    max: Number(process.env.PG_POOL_MAX) || 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  pool.on('error', (err) => {
    console.error('[db] Unexpected idle PostgreSQL client error:', err.message);
  });

  return pool;
}

/**
 * Executes a parameterized SQL query using the shared pool.
 */
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

/**
 * Executes a callback inside a PostgreSQL transaction (BEGIN / COMMIT / ROLLBACK).
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Verifies database connectivity with a lightweight SELECT 1 query.
 */
export async function checkDatabaseHealth(): Promise<{ ok: boolean; error?: string }> {
  try {
    await getPool().query('SELECT 1');
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Database connection failed',
    };
  }
}

/**
 * Gracefully closes the PostgreSQL connection pool.
 */
export async function closeDatabasePool(): Promise<void> {
  if (pool) {
    const current = pool;
    pool = null;
    await current.end();
  }
}
