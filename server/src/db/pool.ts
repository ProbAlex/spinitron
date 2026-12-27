import pg from 'pg';
import type { PgConfig } from '../config.js';

const { Pool } = pg;

export type DbPool = pg.Pool;

function parsePgPort(raw: string | undefined): number {
  if (!raw || raw.trim() === '') return 5432;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Invalid PGPORT value: "${raw}". Expected an integer between 1 and 65535.`);
  }
  return parsed;
}

function readDiscretePgConfigFromEnv(env: NodeJS.ProcessEnv): PgConfig | null {
  const host = env.PGHOST?.trim();
  if (!host) return null;

  return {
    host,
    port: parsePgPort(env.PGPORT),
    user: env.PGUSER?.trim() || undefined,
    password: env.PGPASSWORD,
    database: env.PGDATABASE?.trim() || undefined,
  };
}

export function createPool(
  databaseUrlOrConfig?: string | PgConfig | null,
  env: NodeJS.ProcessEnv = process.env,
): DbPool {
  const baseOptions = {
    max: 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  };

  if (databaseUrlOrConfig && typeof databaseUrlOrConfig === 'object') {
    if (!databaseUrlOrConfig.host?.trim()) {
      throw new Error('PGHOST is required when creating a pool with discrete PostgreSQL config.');
    }
    return new Pool({
      ...baseOptions,
      host: databaseUrlOrConfig.host.trim(),
      port: databaseUrlOrConfig.port,
      user: databaseUrlOrConfig.user,
      password: databaseUrlOrConfig.password,
      database: databaseUrlOrConfig.database,
    });
  }

  const discreteFromEnv = readDiscretePgConfigFromEnv(env);
  if (discreteFromEnv) {
    return new Pool({
      ...baseOptions,
      host: discreteFromEnv.host,
      port: discreteFromEnv.port,
      user: discreteFromEnv.user,
      password: discreteFromEnv.password,
      database: discreteFromEnv.database,
    });
  }

  const connectionString =
    (typeof databaseUrlOrConfig === 'string' ? databaseUrlOrConfig.trim() : '') ||
    (env.DATABASE_URL ?? '').trim();

  if (!connectionString) {
    throw new Error(
      'Database configuration is required: set PGHOST/PGUSER/PGPASSWORD/PGDATABASE or DATABASE_URL.',
    );
  }

  return new Pool({
    ...baseOptions,
    connectionString,
  });
}

export async function pingDb(pool: DbPool): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export async function closePool(pool: DbPool): Promise<void> {
  await pool.end();
}
