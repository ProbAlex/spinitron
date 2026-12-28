import { describe, expect, it } from 'vitest';
import { extractClientIp } from '../app.js';
import {
  DUMMY_PASSWORD_HASH,
  generateSessionToken,
  generateShareSlug,
  hashPassword,
  hashToken,
  verifyPassword,
} from '../auth/crypto.js';
import {
  isSecureRequest,
  SESSION_COOKIE_NAME,
  verifyCsrfOrigin,
} from '../auth/session.js';
import {
  extractSharePath,
  validateWheelOfNamesUrl,
} from '../routes/importWofN.js';
import {
  createShareSchema,
  MAX_MANUAL_WEIGHT,
  registerSchema,
  shareSnapshotSchema,
  wofnProfileSchema,
  workspaceDataSchema,
} from '../schemas.js';

function makeValidStarterWorkspace() {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1 as const,
    activeWheelId: 'wheel-dinner',
    wheels: {
      'wheel-dinner': {
        id: 'wheel-dinner',
        title: "What's for Dinner?",
        description: 'Nested category wheel',
        autoNormalize: true,
        skin: 'grand-roulette' as const,
        paletteId: 'theme-harmony' as const,
        customAccent: '#e11d48',
        spinDurationSec: 5,
        removeWinnerAfterSpin: false,
        options: [
          {
            id: 'opt-1',
            label: 'Asian Food',
            kind: 'wheel' as const,
            linkedWheelId: 'wheel-asian',
            enabled: true,
            weightMode: 'auto' as const,
            manualWeight: 1,
          },
          {
            id: 'opt-2',
            label: 'Cook at Home',
            kind: 'item' as const,
            enabled: true,
            weightMode: 'manual' as const,
            manualWeight: 2.5,
            color: '#2563eb',
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
      'wheel-asian': {
        id: 'wheel-asian',
        title: 'Asian Food',
        autoNormalize: true,
        spinDurationSec: 4.5,
        removeWinnerAfterSpin: false,
        options: [
          {
            id: 'opt-a1',
            label: 'Tonkotsu Ramen',
            kind: 'item' as const,
            enabled: true,
            weightMode: 'auto' as const,
            manualWeight: 1,
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
    },
    wheelOrder: ['wheel-dinner', 'wheel-asian'],
    coin: {
      headsLabel: 'YES',
      tailsLabel: 'NO',
      skin: 'royal-mint' as const,
    },
    preferences: {
      theme: 'fire-red' as const,
      defaultWheelSkin: 'grand-roulette' as const,
      defaultPalette: 'theme-harmony' as const,
      soundEnabled: true,
      soundVolume: 0.65,
      hapticsEnabled: true,
      autoCascadeSubWheels: true,
      celebrationEffects: true,
    },
  };
}

describe('auth/crypto password hashing & tokens', () => {
  it('hashes and verifies a valid password', async () => {
    const hash = await hashPassword('CorrectHorseBatteryStaple!');
    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    expect(await verifyPassword('CorrectHorseBatteryStaple!', hash)).toBe(true);
  });

  it('uses unique random salts for identical passwords', async () => {
    const h1 = await hashPassword('same-password-123');
    const h2 = await hashPassword('same-password-123');
    expect(h1).not.toBe(h2);
    expect(await verifyPassword('same-password-123', h1)).toBe(true);
    expect(await verifyPassword('same-password-123', h2)).toBe(true);
  });

  it('rejects wrong passwords and tampered hashes', async () => {
    const hash = await hashPassword('my-secret-pass');
    expect(await verifyPassword('wrong-secret-pass', hash)).toBe(false);

    // Tamper the last hex character of the derived hash
    const lastChar = hash.slice(-1);
    const flipped = lastChar === '0' ? '1' : '0';
    const tamperedHash = hash.slice(0, -1) + flipped;
    expect(await verifyPassword('my-secret-pass', tamperedHash)).toBe(false);

    // Malformed strings should fail safely without throwing
    expect(await verifyPassword('my-secret-pass', 'not-a-valid-hash')).toBe(false);
    expect(await verifyPassword('my-secret-pass', 'scrypt$16384$8$1$zz$aa')).toBe(false);
    expect(await verifyPassword('any-password', DUMMY_PASSWORD_HASH)).toBe(false);
  });

  it('generates URL-safe session tokens, SHA-256 hashes, and 10-char share slugs', () => {
    const token = generateSessionToken();
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);

    const slug = generateShareSlug();
    expect(slug).toMatch(/^[A-Za-z0-9]{10}$/);
  });
});

describe('validateWheelOfNamesUrl SSRF defense', () => {
  it('allows valid https:// wheelofnames.com and www.wheelofnames.com URLs', () => {
    const u1 = validateWheelOfNamesUrl('https://wheelofnames.com/abc-123');
    expect(u1.hostname).toBe('wheelofnames.com');
    expect(u1.pathname).toBe('/abc-123');

    const u2 = validateWheelOfNamesUrl('https://www.wheelofnames.com/view/xyz-789');
    expect(u2.hostname).toBe('www.wheelofnames.com');
  });

  it('blocks non-HTTPS, IP literals, subdomains, suffix spoofing, ports, and credentials', () => {
    const blockedUrls = [
      'http://wheelofnames.com/abc-123',
      'https://127.0.0.1/abc-123',
      'https://169.254.169.254/latest/meta-data/',
      'https://[::1]/abc-123',
      'https://evil.wheelofnames.com/abc-123',
      'https://wheelofnames.com.evil.com/abc-123',
      'https://wheelofnames.com:8443/abc-123',
      'https://user:pass@wheelofnames.com/abc-123',
      'https://user@wheelofnames.com/abc-123',
      'file:///etc/passwd',
      'javascript:alert(1)',
    ];

    for (const url of blockedUrls) {
      expect(() => validateWheelOfNamesUrl(url), `Expected to block ${url}`).toThrow();
    }
  });
});

describe('workspaceDataSchema validation', () => {
  it('accepts a valid starter workspace', () => {
    const valid = makeValidStarterWorkspace();
    const res = workspaceDataSchema.safeParse(valid);
    expect(res.success).toBe(true);
  });

  it('accepts valid rouletteStyle values and rejects unknown ones', () => {
    const wsEu = makeValidStarterWorkspace();
    wsEu.wheels['wheel-dinner']!.rouletteStyle = 'european';
    expect(workspaceDataSchema.safeParse(wsEu).success).toBe(true);

    const wsUs = makeValidStarterWorkspace();
    wsUs.wheels['wheel-dinner']!.rouletteStyle = 'american';
    expect(workspaceDataSchema.safeParse(wsUs).success).toBe(true);

    const wsBad = makeValidStarterWorkspace();
    (wsBad.wheels['wheel-dinner'] as Record<string, unknown>).rouletteStyle = 'french-invalid';
    expect(workspaceDataSchema.safeParse(wsBad).success).toBe(false);
  });

  it('validates staggerRepeat, eliminationMode, mysteryMode, cooldownCount, and recentSpins', () => {
    const ws = makeValidStarterWorkspace();
    ws.wheels['wheel-dinner']!.staggerRepeat = 4;
    ws.wheels['wheel-dinner']!.eliminationMode = true;
    ws.wheels['wheel-dinner']!.mysteryMode = true;
    ws.wheels['wheel-dinner']!.cooldownCount = 2;
    ws.wheels['wheel-dinner']!.recentSpins = [
      {
        id: 'spin-1',
        wheelId: 'wheel-dinner',
        optionId: 'opt-1',
        optionLabel: 'Ramen',
        pathLabels: ['Asian Food', 'Ramen'],
        timestamp: new Date().toISOString(),
      },
    ];
    expect(workspaceDataSchema.safeParse(ws).success).toBe(true);

    const badStagger = makeValidStarterWorkspace();
    badStagger.wheels['wheel-dinner']!.staggerRepeat = 1;
    expect(workspaceDataSchema.safeParse(badStagger).success).toBe(false);

    const badCooldown = makeValidStarterWorkspace();
    badCooldown.wheels['wheel-dinner']!.cooldownCount = 9;
    expect(workspaceDataSchema.safeParse(badCooldown).success).toBe(false);

    const badSpinLabel = makeValidStarterWorkspace();
    badSpinLabel.wheels['wheel-dinner']!.recentSpins = [
      {
        id: 'spin-bad',
        wheelId: 'wheel-dinner',
        optionId: 'opt-1',
        optionLabel: 'Bad\u0000Label',
        timestamp: new Date().toISOString(),
      },
    ];
    expect(workspaceDataSchema.safeParse(badSpinLabel).success).toBe(false);
  });

  it('validates dice and draw configs and rejects out-of-range fields', () => {
    const ws = makeValidStarterWorkspace();
    ws.dice = {
      skin: 'obsidian-gold',
      usePipsOnD6: true,
      modifier: 2,
      keepRule: 'drop-lowest',
      pool: [
        { id: 'd1', kind: 'd6', sides: 6 },
        { id: 'd2', kind: 'd20', sides: 20 },
        { id: 'd3', kind: 'dF', sides: 3 },
      ],
    };
    ws.draw = {
      skin: 'celestial-gilt',
      deckType: 'loco-108',
      drawCount: 3,
      handCount: 4,
      handNames: ['Alex', 'Sam', 'Jordan', 'Taylor', 'Hand 5', 'Hand 6'],
      dealFaceDown: true,
      autoReshuffle: true,
    };
    expect(workspaceDataSchema.safeParse(ws).success).toBe(true);

    const badDice = makeValidStarterWorkspace();
    badDice.dice = {
      skin: 'casino-ivory',
      usePipsOnD6: true,
      modifier: 0,
      keepRule: 'sum',
      pool: [{ id: 'd1', kind: 'custom', sides: 5000 }],
    };
    expect(workspaceDataSchema.safeParse(badDice).success).toBe(false);

    const badDraw = makeValidStarterWorkspace();
    badDraw.draw = {
      skin: 'royal-parlor',
      deckType: 'double-104',
      drawCount: 1,
      handCount: 9,
      handNames: ['Hand 1'],
      dealFaceDown: false,
      autoReshuffle: false,
    };
    expect(workspaceDataSchema.safeParse(badDraw).success).toBe(false);
  });

  it('rejects more than 200 wheels', () => {
    const ws = makeValidStarterWorkspace();
    const baseWheel = ws.wheels['wheel-asian']!;
    const wheels: Record<string, typeof baseWheel> = {};
    const wheelOrder: string[] = [];
    for (let i = 0; i < 201; i++) {
      const id = `wheel-${i}`;
      wheels[id] = { ...baseWheel, id, title: `Wheel ${i}` };
      wheelOrder.push(id);
    }
    const res = workspaceDataSchema.safeParse({
      ...ws,
      activeWheelId: 'wheel-0',
      wheels,
      wheelOrder,
    });
    expect(res.success).toBe(false);
  });

  it('rejects invalid hex colors', () => {
    const ws = makeValidStarterWorkspace();
    ws.wheels['wheel-dinner']!.customAccent = '#fff';
    expect(workspaceDataSchema.safeParse(ws).success).toBe(false);

    ws.wheels['wheel-dinner']!.customAccent = 'rgb(255,0,0)';
    expect(workspaceDataSchema.safeParse(ws).success).toBe(false);
  });

  it('rejects negative or zero manual weights', () => {
    const ws = makeValidStarterWorkspace();
    ws.wheels['wheel-dinner']!.options[0]!.manualWeight = -5;
    expect(workspaceDataSchema.safeParse(ws).success).toBe(false);

    ws.wheels['wheel-dinner']!.options[0]!.manualWeight = 0;
    expect(workspaceDataSchema.safeParse(ws).success).toBe(false);
  });

  it('rejects oversized option labels (> 120 chars)', () => {
    const ws = makeValidStarterWorkspace();
    ws.wheels['wheel-dinner']!.options[0]!.label = 'A'.repeat(121);
    expect(workspaceDataSchema.safeParse(ws).success).toBe(false);
  });

  it('rejects invalid theme/skin/palette enums', () => {
    const ws = makeValidStarterWorkspace();
    const badTheme = {
      ...ws,
      preferences: { ...ws.preferences, theme: 'not-a-theme' },
    };
    expect(workspaceDataSchema.safeParse(badTheme).success).toBe(false);
  });

  it('rejects manualWeight above MAX_MANUAL_WEIGHT (10000)', () => {
    const ws = makeValidStarterWorkspace();
    ws.wheels['wheel-dinner']!.options[0]!.manualWeight = MAX_MANUAL_WEIGHT;
    expect(workspaceDataSchema.safeParse(ws).success).toBe(true);

    ws.wheels['wheel-dinner']!.options[0]!.manualWeight = MAX_MANUAL_WEIGHT + 1;
    expect(workspaceDataSchema.safeParse(ws).success).toBe(false);
  });

  it('rejects null bytes and bidi control characters in user-supplied strings', () => {
    const wsNullTitle = makeValidStarterWorkspace();
    wsNullTitle.wheels['wheel-dinner']!.title = 'Dinner\u0000Injected';
    expect(workspaceDataSchema.safeParse(wsNullTitle).success).toBe(false);

    const wsNullLabel = makeValidStarterWorkspace();
    wsNullLabel.wheels['wheel-dinner']!.options[0]!.label = 'Ramen\u0000';
    expect(workspaceDataSchema.safeParse(wsNullLabel).success).toBe(false);

    const wsBidi = makeValidStarterWorkspace();
    wsBidi.coin.headsLabel = 'YES\u202E';
    expect(workspaceDataSchema.safeParse(wsBidi).success).toBe(false);

    expect(
      registerSchema.safeParse({
        username: 'validuser',
        password: 'ValidPassword123',
        displayName: 'Bob\u0000Admin',
      }).success,
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        username: 'validuser',
        password: '        ',
      }).success,
    ).toBe(false);

    const validWs = makeValidStarterWorkspace();
    expect(
      createShareSchema.safeParse({
        title: 'Share\u0000Title',
        snapshot: {
          schemaVersion: 1,
          rootWheelId: 'wheel-dinner',
          wheels: validWs.wheels,
          wheelOrder: validWs.wheelOrder,
          theme: 'fire-red',
          defaultWheelSkin: 'grand-roulette',
          defaultPalette: 'theme-harmony',
        },
      }).success,
    ).toBe(false);
  });

  it('enforces activeWheelId, wheel key-id match, and total option cap', () => {
    const wsMissingActive = makeValidStarterWorkspace();
    wsMissingActive.activeWheelId = 'non-existent-wheel';
    expect(workspaceDataSchema.safeParse(wsMissingActive).success).toBe(false);

    const wsMismatchedKey = makeValidStarterWorkspace();
    wsMismatchedKey.wheels['wheel-dinner']!.id = 'different-id';
    expect(workspaceDataSchema.safeParse(wsMismatchedKey).success).toBe(false);

    // 11 wheels * 460 options = 5060 > 5000 total option cap
    const wsTooManyOptions = makeValidStarterWorkspace();
    const baseWheel = wsTooManyOptions.wheels['wheel-asian']!;
    const wheels: Record<string, typeof baseWheel> = {};
    const wheelOrder: string[] = [];
    for (let i = 0; i < 11; i++) {
      const id = `w-${i}`;
      const options = Array.from({ length: 460 }, (_, idx) => ({
        id: `o-${i}-${idx}`,
        label: `Option ${idx}`,
        kind: 'item' as const,
        enabled: true,
        weightMode: 'auto' as const,
        manualWeight: 1,
      }));
      wheels[id] = { ...baseWheel, id, title: `Wheel ${i}`, options };
      wheelOrder.push(id);
    }
    expect(
      workspaceDataSchema.safeParse({
        ...wsTooManyOptions,
        activeWheelId: 'w-0',
        wheels,
        wheelOrder,
      }).success,
    ).toBe(false);

    // Share snapshot enforces rootWheelId existence and 2000 total option cap
    const validWs = makeValidStarterWorkspace();
    expect(
      shareSnapshotSchema.safeParse({
        schemaVersion: 1,
        rootWheelId: 'missing-root',
        wheels: validWs.wheels,
        wheelOrder: validWs.wheelOrder,
        theme: 'fire-red',
        defaultWheelSkin: 'grand-roulette',
        defaultPalette: 'theme-harmony',
      }).success,
    ).toBe(false);
  });
});

describe('Wheel of Names schema & extractSharePath hardening', () => {
  it('validates Wheel of Names API keys as printable non-whitespace ASCII only', () => {
    expect(wofnProfileSchema.safeParse({ apiKey: 'wofn_abc123XYZ-987654' }).success).toBe(
      true,
    );
    expect(wofnProfileSchema.safeParse({ apiKey: 'short12' }).success).toBe(false);
    expect(wofnProfileSchema.safeParse({ apiKey: 'validkey\r\nX-Inject: 1' }).success).toBe(
      false,
    );
    expect(wofnProfileSchema.safeParse({ apiKey: 'validkey1234\n' }).success).toBe(false);
    expect(wofnProfileSchema.safeParse({ apiKey: 'valid key 1234' }).success).toBe(false);
    expect(wofnProfileSchema.safeParse({ apiKey: 'validkey\u00001234' }).success).toBe(
      false,
    );
    expect(wofnProfileSchema.safeParse({ apiKey: 'validkey✨1234' }).success).toBe(false);
  });

  it('rejects locale-only paths and extracts valid share slugs in extractSharePath', () => {
    const rejectedPaths = ['en', 'es', 'fr', 'de', 'pt', 'ja', 'zh', 'pt-br', 'view', 's'];
    for (const seg of rejectedPaths) {
      expect(
        extractSharePath(new URL(`https://wheelofnames.com/${seg}`)),
        `Expected /${seg} to be rejected`,
      ).toBeNull();
    }

    expect(extractSharePath(new URL('https://wheelofnames.com/en/view'))).toBeNull();
    expect(extractSharePath(new URL('https://wheelofnames.com/abc-123'))).toBe('abc-123');
    expect(extractSharePath(new URL('https://wheelofnames.com/en/abc-123'))).toBe('abc-123');
    expect(extractSharePath(new URL('https://wheelofnames.com/en/view/xyz-789'))).toBe(
      'xyz-789',
    );
  });
});

describe('extractClientIp Cloudflare proxy hardening', () => {
  it('honors CF-Connecting-IP when immediate TCP peer is loopback or private', () => {
    expect(
      extractClientIp({
        ip: '172.18.0.2',
        headers: { 'cf-connecting-ip': '203.0.113.42' },
        socket: { remoteAddress: '172.18.0.2' },
      }),
    ).toBe('203.0.113.42');

    expect(
      extractClientIp({
        ip: '127.0.0.1',
        headers: { 'cf-connecting-ip': '2001:db8::1' },
        socket: { remoteAddress: '::ffff:127.0.0.1' },
      }),
    ).toBe('2001:db8::1');

    expect(
      extractClientIp({
        ip: '10.0.0.5',
        headers: { 'cf-connecting-ip': ' 198.51.100.7 , 198.51.100.8 ' },
        socket: { remoteAddress: '10.0.0.5' },
      }),
    ).toBe('198.51.100.7');
  });

  it('ignores CF-Connecting-IP from non-private public peers or malformed values', () => {
    expect(
      extractClientIp({
        ip: '198.51.100.99',
        headers: { 'cf-connecting-ip': '203.0.113.42' },
        socket: { remoteAddress: '198.51.100.99' },
      }),
    ).toBe('198.51.100.99');

    expect(
      extractClientIp({
        ip: '172.18.0.2',
        headers: { 'cf-connecting-ip': 'not-an-ip-address' },
        socket: { remoteAddress: '172.18.0.2' },
      }),
    ).toBe('172.18.0.2');

    expect(
      extractClientIp({
        ip: '127.0.0.1',
        headers: { 'cf-connecting-ip': '1'.repeat(65) },
        socket: { remoteAddress: '127.0.0.1' },
      }),
    ).toBe('127.0.0.1');
  });
});

describe('isSecureRequest & verifyCsrfOrigin checks', () => {
  it('detects HTTPS via protocol, x-forwarded-proto, and Cloudflare cf-visitor', () => {
    expect(isSecureRequest({ protocol: 'https', headers: {} })).toBe(true);
    expect(
      isSecureRequest({ protocol: 'http', headers: { 'x-forwarded-proto': 'https' } }),
    ).toBe(true);
    expect(
      isSecureRequest({
        protocol: 'http',
        headers: { 'cf-visitor': '{"scheme":"https"}' },
      }),
    ).toBe(true);
    expect(
      isSecureRequest({
        protocol: 'http',
        headers: { 'cf-visitor': '{"scheme":"http"}' },
      }),
    ).toBe(false);
  });

  it('allows safe methods regardless of Origin or Sec-Fetch-Site', () => {
    expect(
      verifyCsrfOrigin({
        method: 'GET',
        headers: {
          origin: 'https://external.example',
          'sec-fetch-site': 'cross-site',
          host: 'spinitron.app',
        },
      }),
    ).toBe(true);
  });

  it('allows same-origin Host requests when scheme matches', () => {
    expect(
      verifyCsrfOrigin({
        method: 'POST',
        protocol: 'https',
        headers: { origin: 'https://spinitron.app', host: 'spinitron.app' },
      }),
    ).toBe(true);

    expect(
      verifyCsrfOrigin({
        method: 'POST',
        headers: {
          origin: 'https://spinitron.app',
          host: 'spinitron.app',
          'cf-visitor': '{"scheme":"https"}',
        },
      }),
    ).toBe(true);

    expect(
      verifyCsrfOrigin({
        method: 'PUT',
        protocol: 'http',
        headers: { origin: 'http://100.64.0.10:3000', host: '100.64.0.10:3000' },
      }),
    ).toBe(true);
  });

  it('rejects scheme mismatches and spoofed X-Forwarded-Host headers', () => {
    // HTTPS origin against non-HTTPS request to same host must fail
    expect(
      verifyCsrfOrigin({
        method: 'POST',
        protocol: 'http',
        headers: { origin: 'https://spinitron.app', host: 'spinitron.app' },
      }),
    ).toBe(false);

    // Spoofed X-Forwarded-Host must NOT bypass Host check
    expect(
      verifyCsrfOrigin({
        method: 'DELETE',
        protocol: 'https',
        headers: {
          origin: 'https://evil.example.com',
          'x-forwarded-host': 'evil.example.com',
          host: 'spinitron.app',
        },
      }),
    ).toBe(false);
  });

  it('allows explicitly configured allowedOrigins', () => {
    expect(
      verifyCsrfOrigin(
        {
          method: 'POST',
          headers: {
            origin: 'http://localhost:5173',
            host: 'localhost:3000',
          },
        },
        ['http://localhost:5173'],
      ),
    ).toBe(true);
  });

  it('blocks Sec-Fetch-Site cross-site and same-site on mutating requests', () => {
    expect(
      verifyCsrfOrigin({
        method: 'POST',
        protocol: 'https',
        headers: {
          origin: 'https://spinitron.app',
          host: 'spinitron.app',
          'sec-fetch-site': 'cross-site',
        },
      }),
    ).toBe(false);

    expect(
      verifyCsrfOrigin({
        method: 'POST',
        protocol: 'https',
        headers: {
          origin: 'https://spinitron.app',
          host: 'spinitron.app',
          'sec-fetch-site': 'same-site',
        },
      }),
    ).toBe(false);
  });

  it('blocks missing Origin/Referer on authenticated requests unless Sec-Fetch-Site is same-origin', () => {
    expect(
      verifyCsrfOrigin({
        method: 'POST',
        headers: {
          host: 'spinitron.app',
          cookie: `${SESSION_COOKIE_NAME}=sometokenvalue123456`,
        },
      }),
    ).toBe(false);

    expect(
      verifyCsrfOrigin({
        method: 'PUT',
        cookies: { [SESSION_COOKIE_NAME]: 'sometokenvalue123456' },
        headers: {
          host: 'spinitron.app',
        },
      }),
    ).toBe(false);

    expect(
      verifyCsrfOrigin({
        method: 'POST',
        cookies: { [SESSION_COOKIE_NAME]: 'sometokenvalue123456' },
        headers: {
          host: 'spinitron.app',
          'sec-fetch-site': 'same-origin',
        },
      }),
    ).toBe(true);

    // Unauthenticated CLI request with no Origin/Referer and no cross-site fetch metadata is allowed
    expect(
      verifyCsrfOrigin({
        method: 'POST',
        headers: { host: 'spinitron.app' },
      }),
    ).toBe(true);
  });

  it('blocks disallowed external Origin, null Origin, and external Referer', () => {
    expect(
      verifyCsrfOrigin({
        method: 'POST',
        protocol: 'https',
        headers: { origin: 'https://evil.example', host: 'spinitron.app' },
      }),
    ).toBe(false);

    expect(
      verifyCsrfOrigin({
        method: 'PUT',
        protocol: 'https',
        headers: { origin: 'null', host: 'spinitron.app' },
      }),
    ).toBe(false);

    expect(
      verifyCsrfOrigin({
        method: 'DELETE',
        protocol: 'https',
        headers: { referer: 'https://evil.example/attack.html', host: 'spinitron.app' },
      }),
    ).toBe(false);
  });
});
