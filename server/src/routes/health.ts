import type { FastifyInstance } from 'fastify';
import { pingDb, type DbPool } from '../db/pool.js';

export interface HealthRouteDeps {
  pool: DbPool;
}

export async function registerHealthRoutes(
  app: FastifyInstance,
  deps: HealthRouteDeps,
): Promise<void> {
  app.get('/api/health', async (_req, reply) => {
    const connected = await pingDb(deps.pool);
    const uptimeSec = Math.floor(process.uptime());

    if (!connected) {
      return reply.code(503).send({
        status: 'degraded',
        db: 'disconnected',
        uptimeSec,
      });
    }

    return reply.code(200).send({
      status: 'ok',
      db: 'connected',
      uptimeSec,
    });
  });
}
