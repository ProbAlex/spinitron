import type { FastifyInstance } from 'fastify';
import { resolveSessionUser } from '../auth/session.js';
import type { DbPool } from '../db/pool.js';
import { saveWorkspaceSchema } from '../schemas.js';

export interface WorkspaceRouteDeps {
  pool: DbPool;
}

interface WorkspaceRow {
  revision: number;
  data: unknown;
  updated_at: Date | string;
}

export async function registerWorkspaceRoutes(
  app: FastifyInstance,
  deps: WorkspaceRouteDeps,
): Promise<void> {
  const { pool } = deps;

  app.get('/api/workspace', async (req, reply) => {
    const user = await resolveSessionUser(req, pool);
    if (!user) {
      return reply.code(401).send({
        error: 'Authentication required',
        code: 'UNAUTHORIZED',
      });
    }

    const result = await pool.query<WorkspaceRow>(
      `SELECT revision, data, updated_at
       FROM user_workspaces
       WHERE user_id = $1
       LIMIT 1`,
      [user.id],
    );

    const row = result.rows[0];
    if (!row) {
      return reply.code(200).send({
        workspace: null,
        revision: 0,
        updatedAt: null,
      });
    }

    return reply.code(200).send({
      workspace: row.data,
      revision: row.revision,
      updatedAt:
        row.updated_at instanceof Date
          ? row.updated_at.toISOString()
          : new Date(row.updated_at).toISOString(),
    });
  });

  app.put(
    '/api/workspace',
    {
      bodyLimit: 1_048_576,
      config: {
        rateLimit: {
          max: 120,
          timeWindow: '1 minute',
        },
      },
    },
    async (req, reply) => {
      const user = await resolveSessionUser(req, pool);
      if (!user) {
        return reply.code(401).send({
          error: 'Authentication required',
          code: 'UNAUTHORIZED',
        });
      }

      const parsed = saveWorkspaceSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: parsed.error.issues[0]?.message ?? 'Invalid workspace payload',
          code: 'VALIDATION_ERROR',
        });
      }

      const { workspace, expectedRevision } = parsed.data;
      const serialized = JSON.stringify(workspace);

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        const existingRes = await client.query<{ revision: number }>(
          'SELECT revision FROM user_workspaces WHERE user_id = $1 FOR UPDATE',
          [user.id],
        );

        const existing = existingRes.rows[0];

        if (!existing) {
          const insertRes = await client.query<{
            revision: number;
            updated_at: Date | string;
          }>(
            `INSERT INTO user_workspaces (user_id, schema_version, revision, data, updated_at)
             VALUES ($1, $2, 1, $3::jsonb, NOW())
             RETURNING revision, updated_at`,
            [user.id, workspace.schemaVersion, serialized],
          );

          await client.query('COMMIT');
          const inserted = insertRes.rows[0];
          return reply.code(200).send({
            revision: inserted?.revision ?? 1,
            updatedAt: inserted?.updated_at
              ? inserted.updated_at instanceof Date
                ? inserted.updated_at.toISOString()
                : new Date(inserted.updated_at).toISOString()
              : new Date().toISOString(),
          });
        }

        if (expectedRevision === null) {
          await client.query('ROLLBACK');
          return reply.code(409).send({
            error: 'Workspace already exists on server. Sync and retry.',
            code: 'REVISION_CONFLICT',
            currentRevision: existing.revision,
          });
        }

        if (existing.revision !== expectedRevision) {
          await client.query('ROLLBACK');
          return reply.code(409).send({
            error: 'Revision conflict',
            code: 'REVISION_CONFLICT',
            currentRevision: existing.revision,
          });
        }

        const updateRes = await client.query<{
          revision: number;
          updated_at: Date | string;
        }>(
          `UPDATE user_workspaces
           SET schema_version = $2,
               revision = revision + 1,
               data = $3::jsonb,
               updated_at = NOW()
           WHERE user_id = $1
           RETURNING revision, updated_at`,
          [user.id, workspace.schemaVersion, serialized],
        );

        await client.query('COMMIT');
        const updated = updateRes.rows[0];
        return reply.code(200).send({
          revision: updated?.revision ?? existing.revision + 1,
          updatedAt: updated?.updated_at
            ? updated.updated_at instanceof Date
              ? updated.updated_at.toISOString()
              : new Date(updated.updated_at).toISOString()
            : new Date().toISOString(),
        });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
  );
}
