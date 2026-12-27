import type { FastifyInstance } from 'fastify';
import { generateShareSlug } from '../auth/crypto.js';
import { resolveSessionUser } from '../auth/session.js';
import type { DbPool } from '../db/pool.js';
import { createShareSchema } from '../schemas.js';

export interface ShareRouteDeps {
  pool: DbPool;
}

const MAX_SHARES_PER_USER = 100;
const SLUG_REGEX = /^[A-Za-z0-9_-]{4,32}$/;
const SHARE_BODY_LIMIT_BYTES = 262_144; // 256 KiB
const VIEW_FLUSH_INTERVAL_MS = 30_000;
const MAX_BUFFERED_SLUGS = 10_000;

const pendingShareViews = new Map<string, number>();

export async function flushShareViews(pool: DbPool): Promise<number> {
  if (pendingShareViews.size === 0) {
    return 0;
  }

  const batch = Array.from(pendingShareViews.entries());
  pendingShareViews.clear();

  const slugs: string[] = [];
  const deltas: number[] = [];
  for (const [slug, delta] of batch) {
    if (delta > 0) {
      slugs.push(slug);
      deltas.push(delta);
    }
  }

  if (slugs.length === 0) {
    return 0;
  }

  try {
    await pool.query(
      `UPDATE shared_wheels AS sw
       SET views = sw.views + v.delta
       FROM UNNEST($1::text[], $2::bigint[]) AS v(slug, delta)
       WHERE sw.slug = v.slug`,
      [slugs, deltas],
    );
    return slugs.length;
  } catch (err) {
    // Re-queue deltas on transient failure so view increments aren't dropped
    for (const [slug, delta] of batch) {
      if (delta <= 0) continue;
      if (pendingShareViews.has(slug) || pendingShareViews.size < MAX_BUFFERED_SLUGS) {
        pendingShareViews.set(slug, (pendingShareViews.get(slug) ?? 0) + delta);
      }
    }
    throw err;
  }
}

function isPgUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === '23505'
  );
}

interface SharedWheelRow {
  slug: string;
  title: string;
  views: string | number;
  created_at: Date | string;
  snapshot: unknown;
}

interface SharedWheelSummaryRow {
  slug: string;
  title: string;
  views: string | number;
  created_at: Date | string;
}

function formatCreatedAt(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export async function registerShareRoutes(
  app: FastifyInstance,
  deps: ShareRouteDeps,
): Promise<void> {
  const { pool } = deps;

  const flushTimer = setInterval(() => {
    flushShareViews(pool).catch((err: unknown) => {
      app.log.warn({ err }, 'Failed to flush buffered share view counts');
    });
  }, VIEW_FLUSH_INTERVAL_MS);
  flushTimer.unref();

  app.addHook('onClose', async () => {
    clearInterval(flushTimer);
    try {
      await flushShareViews(pool);
    } catch (err) {
      app.log.warn({ err }, 'Failed to flush buffered share view counts on close');
    }
  });

  app.get('/api/shares', async (req, reply) => {
    const user = await resolveSessionUser(req, pool);
    if (!user) {
      return reply.code(401).send({
        error: 'Authentication required',
        code: 'UNAUTHORIZED',
      });
    }

    const result = await pool.query<SharedWheelSummaryRow>(
      `SELECT slug, title, views, created_at
       FROM shared_wheels
       WHERE owner_id = $1
       ORDER BY created_at DESC`,
      [user.id],
    );

    const shares = result.rows.map((row) => ({
      slug: row.slug,
      title: row.title,
      views: Number(row.views) + (pendingShareViews.get(row.slug) ?? 0),
      createdAt: formatCreatedAt(row.created_at),
      path: `/s/${row.slug}`,
    }));

    return reply.code(200).send({ shares });
  });

  app.post(
    '/api/shares',
    {
      bodyLimit: SHARE_BODY_LIMIT_BYTES,
      config: {
        rateLimit: {
          max: 20,
          timeWindow: '1 hour',
        },
      },
    },
    async (req, reply) => {
      const user = await resolveSessionUser(req, pool);
      if (!user) {
        return reply.code(401).send({
          error: 'Authentication required to publish share links',
          code: 'UNAUTHORIZED',
        });
      }

      const parsed = createShareSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: parsed.error.issues[0]?.message ?? 'Invalid share payload',
          code: 'VALIDATION_ERROR',
        });
      }

      const { title, snapshot } = parsed.data;
      const serializedSnapshot = JSON.stringify(snapshot);

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        const userLock = await client.query<{ id: string }>(
          'SELECT id FROM users WHERE id = $1 FOR UPDATE',
          [user.id],
        );
        if (!userLock.rows[0]) {
          await client.query('ROLLBACK');
          return reply.code(401).send({
            error: 'Authentication required to publish share links',
            code: 'UNAUTHORIZED',
          });
        }

        const countRes = await client.query<{ count: number }>(
          'SELECT COUNT(*)::int AS count FROM shared_wheels WHERE owner_id = $1',
          [user.id],
        );
        const activeCount = countRes.rows[0]?.count ?? 0;
        if (activeCount >= MAX_SHARES_PER_USER) {
          await client.query('ROLLBACK');
          return reply.code(429).send({
            error: `You have reached the maximum of ${MAX_SHARES_PER_USER} active shared wheels`,
            code: 'SHARE_QUOTA_EXCEEDED',
          });
        }

        for (let attempt = 0; attempt < 5; attempt++) {
          const slug = generateShareSlug();
          await client.query('SAVEPOINT share_slug_insert');
          try {
            await client.query(
              `INSERT INTO shared_wheels (slug, owner_id, title, snapshot)
               VALUES ($1, $2, $3, $4::jsonb)`,
              [slug, user.id, title, serializedSnapshot],
            );
            await client.query('RELEASE SAVEPOINT share_slug_insert');
            await client.query('COMMIT');
            return reply.code(201).send({
              slug,
              path: `/s/${slug}`,
            });
          } catch (err) {
            await client.query('ROLLBACK TO SAVEPOINT share_slug_insert');
            if (isPgUniqueViolation(err)) {
              continue;
            }
            throw err;
          }
        }

        await client.query('ROLLBACK');
        return reply.code(500).send({
          error: 'Could not allocate a unique share slug. Please try again.',
          code: 'SLUG_GENERATION_FAILED',
        });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
  );

  app.delete<{ Params: { slug: string } }>(
    '/api/shares/:slug',
    async (req, reply) => {
      const user = await resolveSessionUser(req, pool);
      if (!user) {
        return reply.code(401).send({
          error: 'Authentication required',
          code: 'UNAUTHORIZED',
        });
      }

      const { slug } = req.params;
      if (!SLUG_REGEX.test(slug)) {
        return reply.code(404).send({
          error: 'Shared wheel not found',
          code: 'NOT_FOUND',
        });
      }

      const result = await pool.query(
        'DELETE FROM shared_wheels WHERE slug = $1 AND owner_id = $2',
        [slug, user.id],
      );

      if (!result.rowCount) {
        return reply.code(404).send({
          error: 'Shared wheel not found',
          code: 'NOT_FOUND',
        });
      }

      pendingShareViews.delete(slug);
      return reply.code(200).send({ ok: true });
    },
  );

  app.get<{ Params: { slug: string } }>(
    '/api/shares/:slug',
    {
      config: {
        rateLimit: {
          max: 60,
          timeWindow: '1 minute',
        },
      },
    },
    async (req, reply) => {
      const { slug } = req.params;
      if (!SLUG_REGEX.test(slug)) {
        return reply.code(404).send({
          error: 'Shared wheel not found',
          code: 'NOT_FOUND',
        });
      }

      const result = await pool.query<SharedWheelRow>(
        `SELECT slug, title, views, created_at, snapshot
         FROM shared_wheels
         WHERE slug = $1
         LIMIT 1`,
        [slug],
      );

      const row = result.rows[0];
      if (!row) {
        return reply.code(404).send({
          error: 'Shared wheel not found',
          code: 'NOT_FOUND',
        });
      }

      const bufferedDelta = (pendingShareViews.get(row.slug) ?? 0) + 1;
      if (pendingShareViews.has(row.slug) || pendingShareViews.size < MAX_BUFFERED_SLUGS) {
        pendingShareViews.set(row.slug, bufferedDelta);
      }

      return reply.code(200).send({
        slug: row.slug,
        title: row.title,
        views: Number(row.views) + bufferedDelta,
        createdAt: formatCreatedAt(row.created_at),
        snapshot: row.snapshot,
      });
    },
  );
}
