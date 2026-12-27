import type { FastifyReply, FastifyRequest } from 'fastify';
import type { DbPool } from '../db/pool.js';
import { hashToken } from './crypto.js';

export const SESSION_COOKIE_NAME = 'spinitron_session';
export const SESSION_TTL_DAYS = 30;
export const SESSION_TTL_SECONDS = SESSION_TTL_DAYS * 24 * 60 * 60;
export const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  createdAt: string;
}

export interface SessionContext {
  sessionId: string;
  user: AuthUser;
}

function firstHeaderValue(value: string | string[] | undefined): string | undefined {
  if (!value) return undefined;
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return undefined;
  const first = raw.split(',')[0]?.trim();
  return first || undefined;
}

export function isSecureRequest(
  req: Pick<FastifyRequest, 'headers'> & { protocol?: string },
): boolean {
  if (req.protocol === 'https') return true;
  const forwardedProto = firstHeaderValue(req.headers['x-forwarded-proto']);
  if (forwardedProto && forwardedProto.toLowerCase().startsWith('https')) {
    return true;
  }
  const rawCfVisitor = req.headers['cf-visitor'];
  const cfVisitor = Array.isArray(rawCfVisitor) ? rawCfVisitor[0] : rawCfVisitor;
  if (cfVisitor && cfVisitor.trim().length > 0) {
    try {
      const parsed = JSON.parse(cfVisitor) as { scheme?: unknown };
      if (typeof parsed?.scheme === 'string' && parsed.scheme.toLowerCase() === 'https') {
        return true;
      }
    } catch {
      // Ignore malformed cf-visitor JSON
    }
  }
  return false;
}

export function setSessionCookie(
  reply: FastifyReply,
  req: FastifyRequest,
  rawToken: string,
): void {
  reply.setCookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
    secure: isSecureRequest(req),
  });
}

export function clearSessionCookie(reply: FastifyReply, req: FastifyRequest): void {
  reply.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isSecureRequest(req),
  });
}

interface SessionRow {
  session_id: string;
  id: string;
  username: string;
  display_name: string;
  created_at: Date | string;
}

export async function resolveSession(
  req: FastifyRequest,
  pool: DbPool,
): Promise<SessionContext | null> {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (!rawToken || typeof rawToken !== 'string' || rawToken.length < 16) {
    return null;
  }

  const tokenHash = hashToken(rawToken);
  const result = await pool.query<SessionRow>(
    `SELECT s.id AS session_id, u.id, u.username, u.display_name, u.created_at
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW()
     LIMIT 1`,
    [tokenHash],
  );

  const row = result.rows[0];
  if (!row) return null;

  return {
    sessionId: row.session_id,
    user: {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : new Date(row.created_at).toISOString(),
    },
  };
}

export async function resolveSessionUser(
  req: FastifyRequest,
  pool: DbPool,
): Promise<AuthUser | null> {
  const session = await resolveSession(req, pool);
  return session?.user ?? null;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function normalizeHostForProtocol(host: string, protocol: string): string {
  const lower = host.trim().toLowerCase();
  if (protocol === 'https:' && lower.endsWith(':443')) {
    return lower.slice(0, -4);
  }
  if (protocol === 'http:' && lower.endsWith(':80')) {
    return lower.slice(0, -3);
  }
  return lower;
}

function hasSessionCookie(
  req: Pick<FastifyRequest, 'headers'> & {
    cookies?: Record<string, string | undefined>;
  },
): boolean {
  const parsedToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof parsedToken === 'string' && parsedToken.length > 0) {
    return true;
  }

  const rawCookie = req.headers.cookie;
  if (!rawCookie) return false;
  const headerStr = Array.isArray(rawCookie) ? rawCookie.join('; ') : rawCookie;
  return headerStr.split(';').some((part) => {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) return false;
    const name = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    return name === SESSION_COOKIE_NAME && val.length > 0;
  });
}

function normalizeAllowedOrigin(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Verifies CSRF Origin/Referer and Fetch Metadata for mutating requests.
 * - Safe methods (GET/HEAD/OPTIONS) are always allowed.
 * - Rejects immediately if `Sec-Fetch-Site` is `cross-site` or `same-site`.
 * - If both `Origin` and `Referer` are absent:
 *   - Authenticated requests (carrying the session cookie) are rejected unless
 *     `Sec-Fetch-Site: same-origin` is present.
 *   - Unauthenticated requests (e.g. login/register/import from CLI or same-origin)
 *     are allowed unless blocked by `Sec-Fetch-Site` above.
 * - When `Origin` (or `Referer`) is present, compares full normalized `scheme://host[:port]`
 *   against either `allowedOrigins` OR `${isSecureRequest(req) ? 'https:' : 'http:'}//${Host}`
 *   using ONLY `req.headers.host` (never `x-forwarded-host`).
 */
export function verifyCsrfOrigin(
  req: Pick<FastifyRequest, 'method' | 'headers'> & {
    protocol?: string;
    cookies?: Record<string, string | undefined>;
  },
  allowedOrigins: readonly string[] = [],
): boolean {
  const method = req.method.toUpperCase();
  if (!MUTATING_METHODS.has(method)) {
    return true;
  }

  const secFetchSite = firstHeaderValue(req.headers['sec-fetch-site'])?.toLowerCase();
  if (secFetchSite === 'cross-site' || secFetchSite === 'same-site') {
    return false;
  }

  const rawOrigin = firstHeaderValue(req.headers.origin);
  const rawReferer = firstHeaderValue(req.headers.referer);
  const sourceHeader = rawOrigin ?? rawReferer;

  if (!sourceHeader) {
    if (hasSessionCookie(req)) {
      return secFetchSite === 'same-origin';
    }
    return true;
  }

  let parsed: URL;
  try {
    parsed = new URL(sourceHeader);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  const normalizedOrigin = parsed.origin.toLowerCase();
  for (const allowed of allowedOrigins) {
    const normalizedAllowed = normalizeAllowedOrigin(allowed);
    if (normalizedAllowed && normalizedAllowed === normalizedOrigin) {
      return true;
    }
  }

  const hostHeader = firstHeaderValue(req.headers.host);
  if (!hostHeader) {
    return false;
  }

  const expectedProtocol = isSecureRequest(req) ? 'https:' : 'http:';
  let expectedUrl: URL;
  try {
    expectedUrl = new URL(`${expectedProtocol}//${hostHeader.toLowerCase()}`);
  } catch {
    return false;
  }

  if (
    expectedUrl.pathname !== '/' ||
    expectedUrl.search !== '' ||
    expectedUrl.hash !== '' ||
    expectedUrl.username !== '' ||
    expectedUrl.password !== ''
  ) {
    return false;
  }

  if (
    normalizeHostForProtocol(expectedUrl.host, expectedProtocol) !==
    normalizeHostForProtocol(hostHeader, expectedProtocol)
  ) {
    return false;
  }

  return normalizedOrigin === expectedUrl.origin.toLowerCase();
}
