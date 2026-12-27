import type { DbPool } from './pool.js';

const MIGRATION_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY,
    username TEXT NOT NULL,
    username_lower TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,

  `CREATE TABLE IF NOT EXISTS sessions (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    user_agent TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,

  `CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions (user_id);`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at);`,

  `CREATE TABLE IF NOT EXISTS user_workspaces (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    schema_version INTEGER NOT NULL DEFAULT 1,
    revision INTEGER NOT NULL DEFAULT 1,
    data JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,

  `CREATE TABLE IF NOT EXISTS shared_wheels (
    slug TEXT PRIMARY KEY,
    owner_id UUID REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    snapshot JSONB NOT NULL,
    views BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,

  `CREATE INDEX IF NOT EXISTS idx_shared_wheels_owner_id ON shared_wheels (owner_id);`,

  `DO $$
  BEGIN
    IF EXISTS (
      SELECT 1
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      WHERE t.relname = 'shared_wheels'
        AND c.conname = 'shared_wheels_owner_id_fkey'
        AND c.confdeltype <> 'c'
    ) THEN
      ALTER TABLE shared_wheels DROP CONSTRAINT shared_wheels_owner_id_fkey;
      ALTER TABLE shared_wheels
        ADD CONSTRAINT shared_wheels_owner_id_fkey
        FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE;
    END IF;
  END $$;`,

  `DO $$
  BEGIN
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'shared_wheels'
        AND column_name = 'views'
        AND data_type = 'integer'
    ) THEN
      ALTER TABLE shared_wheels ALTER COLUMN views TYPE BIGINT;
    END IF;
  END $$;`,
];

export async function runMigrations(pool: DbPool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const statement of MIGRATION_STATEMENTS) {
      await client.query(statement);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function cleanupExpiredSessions(pool: DbPool): Promise<number> {
  const result = await pool.query('DELETE FROM sessions WHERE expires_at <= NOW()');
  return result.rowCount ?? 0;
}
