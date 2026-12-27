import type { FastifyInstance } from 'fastify';
import { wofnProfileSchema, wofnUrlSchema } from '../schemas.js';

const ALLOWED_WOFN_HOSTS = new Set(['wheelofnames.com', 'www.wheelofnames.com']);
const UPSTREAM_TIMEOUT_MS = 6_000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 MiB
const SHARE_PATH_REGEX = /^[A-Za-z0-9_-]{3,64}$/;
const LOCALE_SEGMENT_REGEX = /^[a-z]{2}(-[a-z]{2})?$/;
const SKIPPED_PREFIXES = new Set(['view', 'wheel', 'share', 's']);

const NEGATIVE_CACHE_TTL_MS = 60_000;
const NEGATIVE_CACHE_MAX_ENTRIES = 500;
const notFoundShareCache = new Map<string, number>();

function isCachedNotFound(sharePath: string, now = Date.now()): boolean {
  const expiresAt = notFoundShareCache.get(sharePath);
  if (expiresAt === undefined) return false;
  if (expiresAt <= now) {
    notFoundShareCache.delete(sharePath);
    return false;
  }
  return true;
}

function cacheNotFound(sharePath: string, now = Date.now()): void {
  if (notFoundShareCache.size >= NEGATIVE_CACHE_MAX_ENTRIES) {
    for (const [key, exp] of notFoundShareCache) {
      if (exp <= now) {
        notFoundShareCache.delete(key);
      }
    }
  }
  if (notFoundShareCache.size >= NEGATIVE_CACHE_MAX_ENTRIES) {
    const oldestKey = notFoundShareCache.keys().next().value;
    if (oldestKey !== undefined) {
      notFoundShareCache.delete(oldestKey);
    }
  }
  notFoundShareCache.set(sharePath, now + NEGATIVE_CACHE_TTL_MS);
}

/**
 * Pure SSRF-hardened URL validator for Wheel of Names links.
 * Strictly requires:
 * - `https:` protocol ONLY
 * - Hostname strictly `wheelofnames.com` or `www.wheelofnames.com`
 * - No credentials (`user:pass@`)
 * - No non-standard port
 */
export function validateWheelOfNamesUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only https:// wheelofnames.com URLs are allowed');
  }

  if (parsed.username !== '' || parsed.password !== '') {
    throw new Error('URLs with embedded credentials are not allowed');
  }

  if (parsed.port !== '') {
    throw new Error('Custom ports are not allowed');
  }

  const hostLower = parsed.hostname.toLowerCase();
  if (!ALLOWED_WOFN_HOSTS.has(hostLower)) {
    throw new Error('URL host must be wheelofnames.com or www.wheelofnames.com');
  }

  return parsed;
}

class ResponseTooLargeError extends Error {
  constructor() {
    super('Upstream response exceeded 2 MB safety limit');
    this.name = 'ResponseTooLargeError';
  }
}

async function readResponseTextWithLimit(
  res: Response,
  maxBytes = MAX_RESPONSE_BYTES,
): Promise<string> {
  const contentLength = res.headers.get('content-length');
  if (contentLength) {
    const declared = Number.parseInt(contentLength, 10);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new ResponseTooLargeError();
    }
  }

  if (!res.body) {
    return '';
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          throw new ResponseTooLargeError();
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder('utf-8').decode(combined);
}

async function safeUpstreamFetch(
  url: string,
  headers: Record<string, string>,
): Promise<Response> {
  return fetch(url, {
    method: 'GET',
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
}

export function extractSharePath(url: URL): string | null {
  const segments = url.pathname
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (segments.length === 0) return null;

  // Handle patterns like `/abc-123`, `/view/abc-123`, `/en/abc-123`, `/en/view/abc-123`
  let index = 0;

  while (index < segments.length - 1) {
    const seg = segments[index]?.toLowerCase() ?? '';
    if (LOCALE_SEGMENT_REGEX.test(seg) || SKIPPED_PREFIXES.has(seg)) {
      index += 1;
    } else {
      break;
    }
  }

  const candidate = segments[index];
  if (!candidate) {
    return null;
  }

  const candidateLower = candidate.toLowerCase();
  // Reject bare 2-letter locales (en, es, fr, de, pt, ja, zh, ...), xx-yy locales, and routing prefixes
  if (
    LOCALE_SEGMENT_REGEX.test(candidateLower) ||
    SKIPPED_PREFIXES.has(candidateLower) ||
    !SHARE_PATH_REGEX.test(candidate)
  ) {
    return null;
  }

  return candidate;
}

function tryExtractEmbeddedWheelJson(html: string): unknown | null {
  const nextDataMatch =
    /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (nextDataMatch?.[1]) {
    try {
      const parsed = JSON.parse(nextDataMatch[1]) as Record<string, unknown>;
      return parsed;
    } catch {
      // Fall through to other heuristics
    }
  }

  const jsonScriptRegex =
    /<script[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = jsonScriptRegex.exec(html)) !== null) {
    const body = match[1]?.trim();
    if (!body) continue;
    try {
      const parsed = JSON.parse(body) as unknown;
      if (parsed && typeof parsed === 'object') {
        const text = body.toLowerCase();
        if (text.includes('entries') || text.includes('wheelconfig')) {
          return parsed;
        }
      }
    } catch {
      // Continue scanning
    }
  }

  return null;
}

export async function registerImportWofNRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    '/api/import/wheelofnames/profile',
    {
      config: {
        rateLimit: {
          max: 6,
          timeWindow: '1 minute',
        },
      },
    },
    async (req, reply) => {
      const parsed = wofnProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'Please provide a valid Wheel of Names API key',
          code: 'VALIDATION_ERROR',
        });
      }

      // Keep API key in local memory only and never log it
      const { apiKey } = parsed.data;
      const headers = {
        'x-api-key': apiKey,
        Accept: 'application/json',
      };

      try {
        let upstream = await safeUpstreamFetch(
          'https://wheelofnames.com/api/v3/wheels',
          headers,
        );

        if (upstream.status === 404) {
          upstream = await safeUpstreamFetch(
            'https://wheelofnames.com/api/v3/wheels/shared',
            headers,
          );
        }

        if (upstream.status === 401 || upstream.status === 403) {
          return reply.code(401).send({
            error:
              'Wheel of Names rejected this API key. Check that the key is valid and active.',
            code: 'WOFN_INVALID_API_KEY',
          });
        }

        if (!upstream.ok) {
          return reply.code(502).send({
            error: `Wheel of Names API returned status ${upstream.status}. Please try again later.`,
            code: 'WOFN_UPSTREAM_ERROR',
          });
        }

        const text = await readResponseTextWithLimit(upstream);
        let rawPayload: unknown;
        try {
          rawPayload = JSON.parse(text);
        } catch {
          return reply.code(502).send({
            error: 'Wheel of Names returned an unreadable response.',
            code: 'WOFN_INVALID_RESPONSE',
          });
        }

        return reply.code(200).send({ rawPayload });
      } catch (err) {
        if (err instanceof ResponseTooLargeError) {
          return reply.code(502).send({
            error: err.message,
            code: 'WOFN_RESPONSE_TOO_LARGE',
          });
        }
        return reply.code(502).send({
          error:
            'Could not reach Wheel of Names right now. You can also export/copy your list and import it directly.',
          code: 'WOFN_UNREACHABLE',
        });
      }
    },
  );

  app.post(
    '/api/import/wheelofnames/url',
    {
      config: {
        rateLimit: {
          max: 6,
          timeWindow: '1 minute',
        },
      },
    },
    async (req, reply) => {
      const parsed = wofnUrlSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'Please enter a valid Wheel of Names share URL',
          code: 'VALIDATION_ERROR',
        });
      }

      let safeUrl: URL;
      try {
        safeUrl = validateWheelOfNamesUrl(parsed.data.url);
      } catch (err) {
        return reply.code(400).send({
          error: err instanceof Error ? err.message : 'Invalid Wheel of Names URL',
          code: 'INVALID_WOFN_URL',
        });
      }

      const sharePath = extractSharePath(safeUrl);
      if (!sharePath) {
        return reply.code(400).send({
          error:
            'Could not find a shared wheel ID in that URL (expected e.g. https://wheelofnames.com/abc-123).',
          code: 'INVALID_WOFN_SHARE_PATH',
        });
      }

      if (isCachedNotFound(sharePath)) {
        return reply.code(404).send({
          error: 'That Wheel of Names share link could not be found.',
          code: 'WOFN_NOT_FOUND',
        });
      }

      const apiEndpoints = [
        `https://wheelofnames.com/api/v2/wheels/shared?path=${encodeURIComponent(sharePath)}`,
        `https://wheelofnames.com/api/v1/wheels/shared?path=${encodeURIComponent(sharePath)}`,
      ];

      try {
        for (const endpoint of apiEndpoints) {
          const upstream = await safeUpstreamFetch(endpoint, {
            Accept: 'application/json',
          });

          if (upstream.ok) {
            const text = await readResponseTextWithLimit(upstream);
            try {
              const rawPayload: unknown = JSON.parse(text);
              return reply.code(200).send({ rawPayload });
            } catch {
              // Try next fallback
            }
          }
        }

        // Fallback: fetch the shared page itself (still strictly wheelofnames.com, no redirects)
        const pageRes = await safeUpstreamFetch(
          `https://wheelofnames.com/${encodeURIComponent(sharePath)}`,
          { Accept: 'text/html,application/json' },
        );

        if (pageRes.status === 404) {
          cacheNotFound(sharePath);
          return reply.code(404).send({
            error: 'That Wheel of Names share link could not be found.',
            code: 'WOFN_NOT_FOUND',
          });
        }

        if (pageRes.ok) {
          const text = await readResponseTextWithLimit(pageRes);
          const embedded = tryExtractEmbeddedWheelJson(text);
          if (embedded) {
            return reply.code(200).send({ rawPayload: embedded });
          }
        }

        return reply.code(502).send({
          error:
            'Could not extract wheel data from that Wheel of Names link. Try importing with a Wheel of Names API key or pasting the options list.',
          code: 'WOFN_EXTRACT_FAILED',
        });
      } catch (err) {
        if (err instanceof ResponseTooLargeError) {
          return reply.code(502).send({
            error: err.message,
            code: 'WOFN_RESPONSE_TOO_LARGE',
          });
        }
        return reply.code(502).send({
          error: 'Could not reach Wheel of Names right now. Please try again later.',
          code: 'WOFN_UNREACHABLE',
        });
      }
    },
  );
}
