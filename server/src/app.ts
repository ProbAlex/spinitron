import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { verifyCsrfOrigin } from './auth/session.js';
import type { AppConfig } from './config.js';
import type { DbPool } from './db/pool.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerImportWofNRoutes } from './routes/importWofN.js';
import { registerShareRoutes } from './routes/shares.js';
import { registerWorkspaceRoutes } from './routes/workspace.js';

export interface BuildAppOptions {
  config: AppConfig;
  pool: DbPool;
}

const TRUSTED_PROXY_CIDRS = [
  '127.0.0.1',
  '::1',
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
];

const NO_CACHE_STATIC_FILES = new Set([
  'sw.js',
  'registerSW.js',
  'manifest.webmanifest',
]);

function isPrivateOrLoopbackIp(rawAddress: string | undefined): boolean {
  if (!rawAddress) return false;
  let addr = rawAddress.trim().toLowerCase();
  if (addr.startsWith('::ffff:')) {
    addr = addr.slice(7);
  }
  if (addr === '::1') return true;
  if (/^f[cd][0-9a-f]{2}:/.test(addr)) return true;

  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(addr);
  if (!ipv4Match) return false;

  const o1 = Number(ipv4Match[1]);
  const o2 = Number(ipv4Match[2]);
  const o3 = Number(ipv4Match[3]);
  const o4 = Number(ipv4Match[4]);
  if (o1 > 255 || o2 > 255 || o3 > 255 || o4 > 255) return false;

  if (o1 === 127) return true;
  if (o1 === 10) return true;
  if (o1 === 172 && o2 >= 16 && o2 <= 31) return true;
  if (o1 === 192 && o2 === 168) return true;
  return false;
}

/**
 * Extracts the rate-limit client IP.
 * Trusts `CF-Connecting-IP` ONLY when the immediate TCP peer (`req.socket.remoteAddress`)
 * is loopback or RFC1918/ULA private (Docker bridge / Caddy / cloudflared).
 */
export function extractClientIp(
  req: Pick<FastifyRequest, 'headers' | 'ip'> & {
    socket?: { remoteAddress?: string };
  },
): string {
  if (isPrivateOrLoopbackIp(req.socket?.remoteAddress)) {
    const rawHeader = req.headers['cf-connecting-ip'];
    const raw = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    if (typeof raw === 'string') {
      const candidate = raw.split(',')[0]?.trim() ?? '';
      if (candidate.length > 0 && candidate.length <= 64 && net.isIP(candidate) !== 0) {
        return candidate;
      }
    }
  }
  return req.ip;
}

function isApiPath(url: string): boolean {
  return url === '/api' || url.startsWith('/api/') || url.startsWith('/api?');
}

function isNoStoreApiPath(url: string): boolean {
  const pathOnly = url.split('?')[0] ?? '';
  return (
    pathOnly === '/api/workspace' ||
    pathOnly.startsWith('/api/workspace/') ||
    pathOnly.startsWith('/api/auth/') ||
    pathOnly.startsWith('/api/import/')
  );
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const { config, pool } = options;

  const app = Fastify({
    trustProxy: TRUSTED_PROXY_CIDRS,
    bodyLimit: 1_048_576, // 1 MiB
    logger:
      config.nodeEnv === 'test'
        ? false
        : {
            level: config.nodeEnv === 'production' ? 'info' : 'debug',
            redact: [
              'req.headers.cookie',
              'req.headers.authorization',
              'req.headers["x-api-key"]',
            ],
          },
  });

  await app.register(cookie);

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'", 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        mediaSrc: ["'self'", 'blob:', 'data:'],
        workerSrc: ["'self'", 'blob:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: null,
      },
    },
    crossOriginEmbedderPolicy: false,
  });

  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: '1 minute',
    keyGenerator: (req) => extractClientIp(req),
    allowList: (req) => {
      const pathOnly = req.url.split('?')[0];
      return pathOnly === '/api/health';
    },
    errorResponseBuilder: (_req, context) => ({
      error: `Too many requests. Please try again in ${Math.ceil(context.ttl / 1000)} seconds.`,
      code: 'RATE_LIMITED',
    }),
  });

  app.addHook('preHandler', async (req, reply) => {
    if (!isApiPath(req.url)) return;
    if (!verifyCsrfOrigin(req, config.allowedOrigins)) {
      return reply.code(403).send({
        error: 'Cross-site request blocked',
        code: 'CSRF_ORIGIN_MISMATCH',
      });
    }
  });

  app.addHook('onSend', async (req, reply, payload) => {
    if (isNoStoreApiPath(req.url)) {
      reply.header('Cache-Control', 'no-store');
    }
    return payload;
  });

  await registerHealthRoutes(app, { pool });
  await registerAuthRoutes(app, { pool });
  await registerWorkspaceRoutes(app, { pool });
  await registerShareRoutes(app, { pool });
  await registerImportWofNRoutes(app);

  const hasClientDist =
    fs.existsSync(config.clientDistDir) &&
    fs.existsSync(path.join(config.clientDistDir, 'index.html'));

  if (hasClientDist) {
    await app.register(fastifyStatic, {
      root: config.clientDistDir,
      prefix: '/',
      wildcard: false,
      setHeaders: (res, filePath) => {
        if (NO_CACHE_STATIC_FILES.has(path.basename(filePath))) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    });
  }

  app.setNotFoundHandler(async (req, reply) => {
    if (isApiPath(req.url)) {
      return reply.code(404).send({
        error: 'API route not found',
        code: 'NOT_FOUND',
      });
    }

    if (hasClientDist && (req.method === 'GET' || req.method === 'HEAD')) {
      reply.header('Cache-Control', 'no-cache');
      return reply.sendFile('index.html');
    }

    return reply.code(404).send({
      error: 'Not found',
      code: 'NOT_FOUND',
    });
  });

  return app;
}
