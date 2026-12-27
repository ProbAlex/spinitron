import { describe, expect, it } from 'vitest';
import {
  buildBackupJson,
  inspectWheelOfNamesUrl,
  parseImportedContent,
  parsePlainTextOptions,
  sanitizeWorkspaceData,
} from '../core/importExport';
import { createStarterWorkspace } from '../core/starterData';
import { contrastRatio, THEME_LIST, THEMES } from '../core/themes';

describe('Import & Export parsers', () => {
  it('round-trips a full Spinitron backup JSON losslessly', () => {
    const ws = createStarterWorkspace();
    const json = buildBackupJson(ws);
    const parsed = parseImportedContent(json, 'backup.spinitron.json');
    expect(parsed.kind).toBe('spinitron-backup');
    if (parsed.kind === 'spinitron-backup') {
      expect(parsed.workspace.wheelOrder).toEqual(ws.wheelOrder);
      expect(Object.keys(parsed.workspace.wheels)).toEqual(Object.keys(ws.wheels));
      expect(parsed.workspace.wheels['wheel-dinner']?.favorite).toBe(true);
      expect(parsed.workspace.wheels['wheel-thai']?.favorite).toBeUndefined();
      expect(parsed.workspace.preferences.theme).toBe('fire-red');
    }
  });

  it('imports Wheel of Names single .wheel JSON with weights, colors, and enabled flags', () => {
    const sample = JSON.stringify({
      title: 'Lunch Spots',
      entries: [
        { text: 'Ramen', weight: 2, color: 'e11d48', enabled: true },
        { text: 'Tacos', weight: 1, color: '#2563eb', enabled: true },
        { text: 'Closed Spot', weight: 1, enabled: false },
      ],
      config: { spinTime: 7 },
    });
    const parsed = parseImportedContent(sample, 'lunch.wheel');
    expect(parsed.kind).toBe('wheels');
    if (parsed.kind === 'wheels') {
      expect(parsed.wheels).toHaveLength(1);
      const w = parsed.wheels[0]!;
      expect(w.title).toBe('Lunch Spots');
      expect(w.autoNormalize).toBe(false);
      expect(w.spinDurationSec).toBe(7);
      expect(w.options).toHaveLength(3);
      expect(w.options[0]!.manualWeight).toBe(2);
      expect(w.options[0]!.color).toBe('#e11d48');
      expect(w.options[2]!.enabled).toBe(false);
    }
  });

  it('imports Wheel of Names multi-wheel API v3 payloads (wheelConfigs)', () => {
    const multi = JSON.stringify({
      wheelConfigs: [
        { title: 'Dinner', entries: [{ text: 'Pasta' }, { text: 'Sushi' }] },
        { title: 'Dessert', entries: [{ text: 'Gelato' }, { text: 'Cake' }] },
      ],
    });
    const parsed = parseImportedContent(multi, 'profile.json');
    expect(parsed.kind).toBe('wheels');
    if (parsed.kind === 'wheels') {
      expect(parsed.wheels).toHaveLength(2);
      expect(parsed.wheels.map((w) => w.title)).toEqual(['Dinner', 'Dessert']);
    }
  });

  it('parses plain text, CSV weights, and multiplier syntax without mangling valid labels', () => {
    const { options, hasCustomWeights } = parsePlainTextOptions(
      'Ramen\nSushi, 3, #ff0055\nPizza x2\n#1 Pizza Place\nAustin, 78701\nFast X 2\n',
    );
    expect(hasCustomWeights).toBe(true);
    expect(options).toHaveLength(6);
    expect(options[0]!.label).toBe('Ramen');
    expect(options[1]!.label).toBe('Sushi');
    expect(options[1]!.manualWeight).toBe(3);
    expect(options[1]!.color).toBe('#ff0055');
    expect(options[2]!.label).toBe('Pizza');
    expect(options[2]!.manualWeight).toBe(2);
    expect(options[3]!.label).toBe('#1 Pizza Place');
    expect(options[4]!.label).toBe('Austin, 78701');
    expect(options[4]!.manualWeight).toBe(1);
    expect(options[5]!.label).toBe('Fast X 2');
    expect(options[5]!.manualWeight).toBe(1);
  });

  it('imports Wheel of Names weight: 0 entries as disabled and parses { data: [...] } & __NEXT_DATA__ envelopes', () => {
    const zeroWeightPayload = JSON.stringify({
      title: 'Zero Weight Wheel',
      colorSettings: [
        { color: '#ff0000', enabled: true },
        { color: '#00ff00', enabled: true },
        { color: '#0000ff', enabled: true },
      ],
      entries: [
        { text: 'Active A', weight: 1 },
        { text: 'Disabled Zero Num', weight: 0 },
        { text: 'Disabled Zero Str', weight: '0' },
        { text: 'Active D', weight: 1 },
      ],
    });
    const parsedZero = parseImportedContent(zeroWeightPayload, 'zero.wheel');
    expect(parsedZero.kind).toBe('wheels');
    if (parsedZero.kind === 'wheels') {
      const w = parsedZero.wheels[0]!;
      expect(w.options[0]!.enabled).toBe(true);
      expect(w.options[1]!.enabled).toBe(false);
      expect(w.options[2]!.enabled).toBe(false);
      expect(w.options[3]!.enabled).toBe(true);
      // First and last slice avoid identical palette color when length % palette === 1
      expect(w.options[0]!.color).not.toBe(w.options[3]!.color);
    }

    // { data: [...] } envelope
    const dataArrayPayload = JSON.stringify({
      data: [
        { title: 'Team A', entries: [{ text: 'Alice' }, { text: 'Bob' }] },
        { title: 'Team B', entries: [{ text: 'Cara' }, { text: 'Dan' }] },
      ],
    });
    const parsedDataArray = parseImportedContent(dataArrayPayload, 'teams.json');
    expect(parsedDataArray.kind).toBe('wheels');
    if (parsedDataArray.kind === 'wheels') {
      expect(parsedDataArray.wheels.map((w) => w.title)).toEqual(['Team A', 'Team B']);
    }

    // Next.js __NEXT_DATA__ nested envelope
    const nextDataPayload = JSON.stringify({
      props: {
        pageProps: {
          initialState: {
            wheelConfig: {
              title: 'NextJS Wheel',
              entries: [{ text: 'One' }, { text: 'Two' }, { text: 'Three' }],
            },
          },
        },
      },
    });
    const parsedNext = parseImportedContent(nextDataPayload, 'next.json');
    expect(parsedNext.kind).toBe('wheels');
    if (parsedNext.kind === 'wheels') {
      expect(parsedNext.wheels).toHaveLength(1);
      expect(parsedNext.wheels[0]!.title).toBe('NextJS Wheel');
      expect(parsedNext.wheels[0]!.options).toHaveLength(3);
    }
  });

  it('sanitizes invalid skins/palettes, deduplicates wheelOrder, clamps long IDs, and strips control chars', () => {
    const longId = 'w-'.padEnd(200, 'x');
    const raw = {
      schemaVersion: 1,
      activeWheelId: longId,
      wheelOrder: ['w1', 'w1', longId, 'nonexistent'],
      wheels: {
        w1: {
          id: 'w1',
          title: 'Clean\u0000Title\u0007',
          skin: 'not-a-real-skin',
          paletteId: 'bogus-palette',
          options: [
            {
              id: 'o'.repeat(160),
              label: 'Opt\u0001One',
              kind: 'wheel',
              linkedWheelId: longId,
              enabled: true,
              weightMode: 'manual',
              manualWeight: 999999,
            },
          ],
        },
        [longId]: {
          id: longId,
          title: 'Second',
          options: [{ id: 'opt-2', label: 'Two', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 }],
        },
      },
      coin: {
        headsLabel: '   ',
        tailsLabel: '\u0000',
        skin: 'fake-coin-skin',
      },
      preferences: {
        theme: 'unknown-theme',
        defaultWheelSkin: 'fake-skin',
        defaultPalette: 'fake-palette',
      },
    };

    const sanitized = sanitizeWorkspaceData(raw);
    expect(sanitized).not.toBeNull();
    if (!sanitized) return;

    expect(sanitized.wheelOrder).toHaveLength(2);
    expect(new Set(sanitized.wheelOrder).size).toBe(2);
    expect(sanitized.wheels.w1!.title).toBe('CleanTitle');
    expect(sanitized.wheels.w1!.skin).toBeUndefined();
    expect(sanitized.wheels.w1!.paletteId).toBeUndefined();
    expect(sanitized.wheels.w1!.options[0]!.id.length).toBeLessThanOrEqual(128);
    expect(sanitized.wheels.w1!.options[0]!.label).toBe('OptOne');
    expect(sanitized.wheels.w1!.options[0]!.manualWeight).toBe(10000);
    // Long wheel ID was regenerated and linkedWheelId + activeWheelId were remapped cleanly
    const secondId = sanitized.wheelOrder.find((id) => id !== 'w1')!;
    expect(secondId.length).toBeLessThanOrEqual(128);
    expect(sanitized.activeWheelId).toBe(secondId);
    expect(sanitized.wheels.w1!.options[0]!.linkedWheelId).toBe(secondId);

    expect(sanitized.coin.headsLabel).toBe('YES');
    expect(sanitized.coin.tailsLabel).toBe('NO');
    expect(sanitized.coin.skin).toBe('royal-mint');
    expect(sanitized.preferences.theme).toBe('fire-red');
    expect(sanitized.preferences.defaultWheelSkin).toBe('grand-roulette');
    expect(sanitized.preferences.defaultPalette).toBe('theme-harmony');
  });

  it('inspects Wheel of Names URLs safely, upgrades http to https, and rejects non-wheelofnames hosts', () => {
    const queryRes = inspectWheelOfNamesUrl(
      'https://wheelofnames.com/view?entries=Apple,Banana,Cherry&title=Fruit&colors=ff0000,00ff00',
    );
    expect(queryRes.type).toBe('query-wheel');
    if (queryRes.type === 'query-wheel') {
      expect(queryRes.wheel.title).toBe('Fruit');
      expect(queryRes.wheel.options).toHaveLength(3);
    }

    const shareRes = inspectWheelOfNamesUrl('http://wheelofnames.com/abc-123');
    expect(shareRes.type).toBe('share-link');
    if (shareRes.type === 'share-link') {
      expect(shareRes.url).toBe('https://wheelofnames.com/abc-123');
    }

    const badRes = inspectWheelOfNamesUrl('http://127.0.0.1:8080/internal');
    expect(badRes.type).toBe('invalid');
  });
});

describe('Theme WCAG 2.2 AA contrast verification', () => {
  it('ensures every theme meets WCAG AA contrast across text, accentInk, focusRing, danger, success, and warning', () => {
    expect(THEMES['fire-red'].themeColor).toBe(THEMES['fire-red'].cssVars.bgBase);

    for (const theme of THEME_LIST) {
      const v = theme.cssVars;
      expect(
        contrastRatio(v.textPrimary, v.bgBase),
        `${theme.id} textPrimary on bgBase`,
      ).toBeGreaterThanOrEqual(7);
      expect(
        contrastRatio(v.textPrimary, v.bgSurface),
        `${theme.id} textPrimary on bgSurface`,
      ).toBeGreaterThanOrEqual(7);
      expect(
        contrastRatio(v.textSecondary, v.bgSurface),
        `${theme.id} textSecondary on bgSurface`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(v.textOnAccent, v.accent),
        `${theme.id} textOnAccent on accent`,
      ).toBeGreaterThanOrEqual(4.5);

      const minAccentInk = theme.id === 'porcelain-ivory' ? 8.5 : 7;
      expect(
        contrastRatio(v.accentInk, v.bgSurface),
        `${theme.id} accentInk on bgSurface`,
      ).toBeGreaterThanOrEqual(minAccentInk);
      expect(
        contrastRatio(v.accentInk, v.bgSurfaceElevated),
        `${theme.id} accentInk on bgSurfaceElevated`,
      ).toBeGreaterThanOrEqual(minAccentInk);

      expect(
        contrastRatio(v.focusRing, v.bgSurface),
        `${theme.id} focusRing on bgSurface`,
      ).toBeGreaterThanOrEqual(3);
      expect(
        contrastRatio(v.focusRing, v.bgSurfaceElevated),
        `${theme.id} focusRing on bgSurfaceElevated`,
      ).toBeGreaterThanOrEqual(3);

      expect(
        contrastRatio(v.dangerInk, v.dangerBg),
        `${theme.id} dangerInk on dangerBg`,
      ).toBeGreaterThanOrEqual(5.5);

      expect(
        contrastRatio(v.success, v.bgSurface),
        `${theme.id} success on bgSurface`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(v.success, v.bgSurfaceElevated),
        `${theme.id} success on bgSurfaceElevated`,
      ).toBeGreaterThanOrEqual(4.5);

      expect(
        contrastRatio(v.warning, v.bgSurface),
        `${theme.id} warning on bgSurface`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(v.warning, v.bgSurfaceElevated),
        `${theme.id} warning on bgSurfaceElevated`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});
