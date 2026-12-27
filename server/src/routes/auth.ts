import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import {
  DUMMY_PASSWORD_HASH,
  generateSessionToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from '../auth/crypto.js';
import {
  clearSessionCookie,
  resolveSession,
  resolveSessionUser,
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  setSessionCookie,
  type AuthUser,
} from '../auth/session.js';
import type { DbPool } from '../db/pool.js';
import {
  changePasswordSchema,
  deleteAccountSchema,
  loginSchema,
  logoutSchema,
  registerSchema,
} from '../schemas.js';

export interface AuthRouteDeps {
  pool: DbPool;
}

const MAX_SESSIONS_PER_USER = 20;

interface Queryable {
  query: DbPool['query'];
}

interface UserRow {
  id: string;
  username: string;
  display_name: string;
  password_hash: string;
  created_at: Date | string;
}

function toAuthUser(row: Pick<UserRow, 'id' | 'username' | 'display_name' | 'created_at'>): AuthUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : new Date(row.created_at).toISOString(),
  };
}

function isPgUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === '23505'
  );
}

async function createSession(
  db: Queryable,
  userId: string,
  userAgent: string | undefined,
): Promise<string> {
  const sessionId = crypto.randomUUID();
  const rawToken = generateSessionToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const safeUserAgent = userAgent ? userAgent.slice(0, 512) : null;

  await db.query(
    `INSERT INTO sessions (id, user_id, token_hash, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [sessionId, userId, tokenHash, safeUserAgent, expiresAt],
  );

  return rawToken;
}

async function pruneExcessSessions(db: Queryable, userId: string): Promise<void> {
  await db.query(
    `DELETE FROM sessions
     WHERE id IN (
       SELECT id
       FROM sessions
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC
       OFFSET $2
     )`,
    [userId, MAX_SESSIONS_PER_USER],
  );
}

export async function registerAuthRoutes(
  app: FastifyInstance,
  deps: AuthRouteDeps,
): Promise<void> {
  const { pool } = deps;

  app.get('/api/auth/me', async (req, reply) => {
    const user = await resolveSessionUser(req, pool);
    return reply.code(200).send({ user });
  });

  app.post(
    '/api/auth/register',
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '15 minutes',
        },
      },
    },
    async (req, reply) => {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: parsed.error.issues[0]?.message ?? 'Invalid registration payload',
          code: 'VALIDATION_ERROR',
        });
      }

      const { username, password } = parsed.data;
      const usernameLower = username.toLowerCase();
      const displayName = parsed.data.displayName || username;
      const passwordHash = await hashPassword(password);
      const userId = crypto.randomUUID();

      let insertedRow: UserRow | undefined;
      try {
        const result = await pool.query<UserRow>(
          `INSERT INTO users (id, username, username_lower, display_name, password_hash)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, username, display_name, password_hash, created_at`,
          [userId, username, usernameLower, displayName, passwordHash],
        );
        insertedRow = result.rows[0];
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          return reply.code(409).send({
            error: 'That username is already taken',
            code: 'USERNAME_TAKEN',
          });
        }
        throw err;
      }

      if (!insertedRow) {
        return reply.code(500).send({
          error: 'Failed to create account',
          code: 'ACCOUNT_CREATE_FAILED',
        });
      }

      const rawToken = await createSession(
        pool,
        insertedRow.id,
        typeof req.headers['user-agent'] === 'string'
          ? req.headers['user-agent']
          : undefined,
      );
      setSessionCookie(reply, req, rawToken);

      return reply.code(201).send({ user: toAuthUser(insertedRow) });
    },
  );

  app.post(
    '/api/auth/login',
    {
      config: {
        rateLimit: {
          max: 15,
          timeWindow: '15 minutes',
        },
      },
    },
    async (req, reply) => {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: parsed.error.issues[0]?.message ?? 'Invalid login credentials',
          code: 'VALIDATION_ERROR',
        });
      }

      const usernameLower = parsed.data.username.toLowerCase();
      const result = await pool.query<UserRow>(
        `SELECT id, username, display_name, password_hash, created_at
         FROM users
         WHERE username_lower = $1
         LIMIT 1`,
        [usernameLower],
      );

      const userRow = result.rows[0];
      const hashToVerify = userRow ? userRow.password_hash : DUMMY_PASSWORD_HASH;
      const passwordValid = await verifyPassword(parsed.data.password, hashToVerify);

      if (!userRow || !passwordValid) {
        return reply.code(401).send({
          error: 'Invalid username or password',
          code: 'INVALID_CREDENTIALS',
        });
      }

      const existingRawToken = req.cookies?.[SESSION_COOKIE_NAME];
      const userAgent =
        typeof req.headers['user-agent'] === 'string'
          ? req.headers['user-agent']
          : undefined;

      let rawToken: string;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        if (
          typeof existingRawToken === 'string' &&
          existingRawToken.length >= 16
        ) {
          await client.query('DELETE FROM sessions WHERE token_hash = $1', [
            hashToken(existingRawToken),
          ]);
        }
        rawToken = await createSession(client, userRow.id, userAgent);
        await pruneExcessSessions(client, userRow.id);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }

      setSessionCookie(reply, req, rawToken);

      return reply.code(200).send({ user: toAuthUser(userRow) });
    },
  );

  app.post('/api/auth/logout', async (req, reply) => {
    const parsed = logoutSchema.safeParse(req.body);
    const allDevices = parsed.success ? Boolean(parsed.data?.allDevices) : false;

    const session = await resolveSession(req, pool);
    if (session) {
      if (allDevices) {
        await pool.query('DELETE FROM sessions WHERE user_id = $1', [session.user.id]);
      } else {
        await pool.query('DELETE FROM sessions WHERE id = $1', [session.sessionId]);
      }
    }

    clearSessionCookie(reply, req);
    return reply.code(200).send({ ok: true });
  });

  app.post(
    '/api/auth/password',
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
        },
      },
    },
    async (req, reply) => {
      const session = await resolveSession(req, pool);
      if (!session) {
        return reply.code(401).send({
          error: 'Authentication required',
          code: 'UNAUTHORIZED',
        });
      }

      const parsed = changePasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: parsed.error.issues[0]?.message ?? 'Invalid password change payload',
          code: 'VALIDATION_ERROR',
        });
      }

      const userRes = await pool.query<{ password_hash: string }>(
        'SELECT password_hash FROM users WHERE id = $1 LIMIT 1',
        [session.user.id],
      );
      const currentHash = userRes.rows[0]?.password_hash;
      if (!currentHash) {
        clearSessionCookie(reply, req);
        return reply.code(401).send({
          error: 'Authentication required',
          code: 'UNAUTHORIZED',
        });
      }

      const matches = await verifyPassword(parsed.data.currentPassword, currentHash);
      if (!matches) {
        return reply.code(401).send({
          error: 'Current password is incorrect',
          code: 'INVALID_PASSWORD',
        });
      }

      const newHash = await hashPassword(parsed.data.newPassword);
      const userAgent =
        typeof req.headers['user-agent'] === 'string'
          ? req.headers['user-agent']
          : undefined;

      let rotatedToken: string;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2',
          [newHash, session.user.id],
        );
        await client.query('DELETE FROM sessions WHERE user_id = $1', [
          session.user.id,
        ]);
        rotatedToken = await createSession(client, session.user.id, userAgent);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }

      setSessionCookie(reply, req, rotatedToken);
      return reply.code(200).send({ ok: true });
    },
  );

  app.delete(
    '/api/auth/account',
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
        },
      },
    },
    async (req, reply) => {
      const session = await resolveSession(req, pool);
      if (!session) {
        return reply.code(401).send({
          error: 'Authentication required',
          code: 'UNAUTHORIZED',
        });
      }

      const parsed = deleteAccountSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: parsed.error.issues[0]?.message ?? 'Password confirmation is required',
          code: 'VALIDATION_ERROR',
        });
      }

      const userRes = await pool.query<{ password_hash: string }>(
        'SELECT password_hash FROM users WHERE id = $1 LIMIT 1',
        [session.user.id],
      );
      const currentHash = userRes.rows[0]?.password_hash;
      if (!currentHash) {
        clearSessionCookie(reply, req);
        return reply.code(401).send({
          error: 'Authentication required',
          code: 'UNAUTHORIZED',
        });
      }

      const matches = await verifyPassword(parsed.data.password, currentHash);
      if (!matches) {
        return reply.code(401).send({
          error: 'Password is incorrect',
          code: 'INVALID_PASSWORD',
        });
      }

      await pool.query('DELETE FROM users WHERE id = $1', [session.user.id]);
      clearSessionCookie(reply, req);

      return reply.code(200).send({ ok: true });
    },
  );
}
