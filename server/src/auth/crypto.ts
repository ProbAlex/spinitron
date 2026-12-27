import crypto from 'node:crypto';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SALT_BYTES = 16;

const HEX_REGEX = /^[0-9a-f]+$/i;
const SLUG_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const SLUG_LENGTH = 10;

function scryptAsync(
  password: string,
  salt: Buffer,
  keylen: number,
  options: crypto.ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, options, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(SALT_BYTES);
  const derived = await scryptAsync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: 64 * 1024 * 1024,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const parts = stored.split('$');
    if (parts.length !== 6) return false;

    const [scheme, nStr, rStr, pStr, saltHex, hashHex] = parts;
    if (scheme !== 'scrypt' || !nStr || !rStr || !pStr || !saltHex || !hashHex) {
      return false;
    }

    const N = Number.parseInt(nStr, 10);
    const r = Number.parseInt(rStr, 10);
    const p = Number.parseInt(pStr, 10);

    if (
      !Number.isInteger(N) ||
      !Number.isInteger(r) ||
      !Number.isInteger(p) ||
      N < 1024 ||
      N > 131072 ||
      (N & (N - 1)) !== 0 ||
      r < 1 ||
      r > 32 ||
      p < 1 ||
      p > 16
    ) {
      return false;
    }

    if (
      saltHex.length < 16 ||
      saltHex.length % 2 !== 0 ||
      hashHex.length < 32 ||
      hashHex.length % 2 !== 0 ||
      !HEX_REGEX.test(saltHex) ||
      !HEX_REGEX.test(hashHex)
    ) {
      return false;
    }

    const salt = Buffer.from(saltHex, 'hex');
    const expectedHash = Buffer.from(hashHex, 'hex');

    const derived = await scryptAsync(password, salt, expectedHash.length, {
      N,
      r,
      p,
      maxmem: 128 * 1024 * 1024,
    });

    if (derived.length !== expectedHash.length) {
      return false;
    }

    return crypto.timingSafeEqual(derived, expectedHash);
  } catch {
    return false;
  }
}

/**
 * Valid dummy scrypt hash used when a login username does not exist so the
 * server still executes scrypt derivation and prevents timing enumeration.
 */
export const DUMMY_PASSWORD_HASH =
  'scrypt$16384$8$1$000102030405060708090a0b0c0d0e0f$' + '00'.repeat(64);

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export function generateShareSlug(): string {
  const maxByte = 256 - (256 % SLUG_ALPHABET.length); // 248 (eliminates modulo bias for 62 chars)
  let slug = '';
  while (slug.length < SLUG_LENGTH) {
    const bytes = crypto.randomBytes(16);
    for (const byte of bytes) {
      if (byte < maxByte) {
        const ch = SLUG_ALPHABET[byte % SLUG_ALPHABET.length];
        if (ch) {
          slug += ch;
          if (slug.length === SLUG_LENGTH) break;
        }
      }
    }
  }
  return slug;
}
