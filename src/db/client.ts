import 'server-only';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { getEnv } from '@/lib/env';
import * as schema from './schema.ts';

function createDb() {
  const env = getEnv();
  const pool = new pg.Pool({
    connectionString: env.DATABASE_URL,
    max: env.DATABASE_POOL_MAX,
    connectionTimeoutMillis: 5000,
    statement_timeout: env.DATABASE_STATEMENT_TIMEOUT_MS,
  });
  // Without a listener, a connection that drops while idle would crash the server.
  pool.on('error', (error) => console.error('Idle database connection failed:', error.message));
  return drizzle({ client: pool, schema });
}

// On globalThis, so hot reloading in development reuses the pool.
const store = globalThis as { db?: ReturnType<typeof createDb> };

export function getDb() {
  store.db ??= createDb();
  return store.db;
}
