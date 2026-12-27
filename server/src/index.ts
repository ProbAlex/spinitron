import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { cleanupExpiredSessions, runMigrations } from './db/migrations.js';
import { closePool, createPool } from './db/pool.js';

const SESSION_CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

async function main(): Promise<void> {
  const config = loadConfig();
  const pool = createPool(config.databaseUrl);

  await runMigrations(pool);
  await cleanupExpiredSessions(pool);

  const app = await buildApp({ config, pool });

  const cleanupTimer = setInterval(() => {
    cleanupExpiredSessions(pool).catch((err: unknown) => {
      app.log.warn({ err }, 'Failed to clean up expired sessions');
    });
  }, SESSION_CLEANUP_INTERVAL_MS);
  cleanupTimer.unref();

  let shuttingDown = false;
  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info({ signal }, 'Shutting down Spinitron server...');
    clearInterval(cleanupTimer);
    try {
      await app.close();
      await closePool(pool);
      process.exit(0);
    } catch (err) {
      app.log.error({ err }, 'Error during graceful shutdown');
      process.exit(1);
    }
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  await app.listen({
    host: '0.0.0.0',
    port: config.port,
  });
}

main().catch((err: unknown) => {
  console.error('Fatal error starting Spinitron server:', err);
  process.exit(1);
});
