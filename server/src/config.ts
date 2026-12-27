import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type NodeEnv = 'development' | 'production' | 'test';

export interface PgConfig {
  host: string;
  port: number;
  user?: string;
  password?: string;
  database?: string;
}

export interface AppConfig {
  port: number;
  nodeEnv: NodeEnv;
  databaseUrl: string;
  pg: PgConfig | null;
  allowedOrigins: string[];
  clientDistDir: string;
}

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const defaultClientDistDir = path.resolve(currentDir, '../../client/dist');

function parsePort(raw: string | undefined): number {
  if (!raw || raw.trim() === '') return 3000;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Invalid PORT value: "${raw}". Expected an integer between 1 and 65535.`);
  }
  return parsed;
}

function parseNodeEnv(raw: string | undefined): NodeEnv {
  if (raw === 'production' || raw === 'test' || raw === 'development') {
    return raw;
  }
  return 'development';
}

function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  const origins: string[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      const url = new URL(trimmed);
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        origins.push(url.origin.toLowerCase());
      }
    } catch {
      // Ignore malformed entries rather than crashing startup on accidental whitespace/commas
    }
  }
  return Array.from(new Set(origins));
}

function parsePgPort(raw: string | undefined): number {
  if (!raw || raw.trim() === '') return 5432;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Invalid PGPORT value: "${raw}". Expected an integer between 1 and 65535.`);
  }
  return parsed;
}

function parsePgConfig(env: NodeJS.ProcessEnv): PgConfig | null {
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

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const port = parsePort(env.PORT);
  const nodeEnv = parseNodeEnv(env.NODE_ENV);
  const databaseUrl = (env.DATABASE_URL ?? '').trim();
  const pg = parsePgConfig(env);
  const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);
  const clientDistDir = env.CLIENT_DIST_DIR?.trim()
    ? path.resolve(env.CLIENT_DIST_DIR.trim())
    : defaultClientDistDir;

  return {
    port,
    nodeEnv,
    databaseUrl,
    pg,
    allowedOrigins,
    clientDistDir,
  };
}
