import { z } from 'zod';

export const USERNAME_REGEX = /^[a-zA-Z0-9._-]+$/;
export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
export const WOFN_API_KEY_REGEX = /^[\x21-\x7E]{8,256}$/;
export const CONTROL_OR_BIDI_CHARS_REGEX =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/;

export const MAX_MANUAL_WEIGHT = 10_000;
export const MAX_WORKSPACE_TOTAL_OPTIONS = 5_000;
export const MAX_SHARE_TOTAL_OPTIONS = 2_000;

function noControlChars<T extends z.ZodString>(schema: T) {
  return schema.refine(
    (value) => !CONTROL_OR_BIDI_CHARS_REGEX.test(value),
    'Text contains disallowed control characters',
  );
}

export const themeIdSchema = z.enum([
  'fire-red',
  'magic-blue',
  'mint-green',
  'calm-purple',
  'earth-yellow',
  'rose-quartz',
  'sunset-orange',
  'arctic-teal',
  'obsidian-mono',
  'porcelain-ivory',
]);

export const wheelSkinIdSchema = z.enum([
  'grand-roulette',
  'marquee-vegas',
  'cyber-neon',
  'celestial-astrolabe',
  'porcelain-brass',
  'vinyl-turntable',
]);

export const coinSkinIdSchema = z.enum([
  'royal-mint',
  'obsidian-chip',
  'neon-token',
  'vintage-brass',
  'prism-foil',
]);

export const diceSkinIdSchema = z.enum([
  'casino-ivory',
  'obsidian-gold',
  'ruby-acrylic',
  'emerald-jade',
  'cyber-prism',
]);

export const dieKindSchema = z.enum([
  'd2',
  'd4',
  'd6',
  'd8',
  'd10',
  'd12',
  'd20',
  'd100',
  'dF',
  'custom',
]);

export const diceKeepRuleSchema = z.enum([
  'sum',
  'highest',
  'lowest',
  'drop-lowest',
  'drop-highest',
]);

export const dicePoolItemSchema = z.object({
  id: z.string().min(1).max(128),
  kind: dieKindSchema,
  sides: z.number().int().min(2).max(1000),
});

export const diceConfigSchema = z.object({
  skin: diceSkinIdSchema,
  usePipsOnD6: z.boolean(),
  modifier: z.number().int().min(-50).max(50),
  keepRule: diceKeepRuleSchema,
  pool: z.array(dicePoolItemSchema).min(1).max(24),
});

export const cardSkinIdSchema = z.enum([
  'royal-parlor',
  'obsidian-foil',
  'casino-linen',
  'celestial-gilt',
  'neon-holo',
]);

export const deckTypeIdSchema = z.enum([
  'standard-52',
  'standard-54',
  'double-104',
  'double-108',
  'loco-108',
  'euchre-24',
  'tarot-22',
  'wheel-deck',
]);

export const drawConfigSchema = z.object({
  skin: cardSkinIdSchema,
  deckType: deckTypeIdSchema,
  sourceWheelId: z.string().min(1).max(128).optional(),
  drawCount: z.number().int().min(1).max(10),
  handCount: z.number().int().min(1).max(6),
  handNames: z.array(noControlChars(z.string().min(1).max(32))).min(1).max(6),
  dealFaceDown: z.boolean(),
  autoReshuffle: z.boolean(),
});

export const slicePaletteIdSchema = z.enum([
  'theme-harmony',
  'casino-alternating',
  'jewel-tones',
  'tonal-monochrome',
  'high-contrast',
  'pastel-velvet',
]);

export const hexColorSchema = z.string().regex(HEX_COLOR_REGEX, 'Invalid #RRGGBB hex color');

export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(32, 'Username must be at most 32 characters')
    .regex(
      USERNAME_REGEX,
      'Username may only contain letters, numbers, dots, underscores, and hyphens',
    ),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be at most 128 characters')
    .refine((p) => p.trim().length > 0, 'Password cannot be whitespace only'),
  displayName: noControlChars(
    z
      .string()
      .trim()
      .min(1, 'Display name cannot be empty')
      .max(48, 'Display name must be at most 48 characters'),
  ).optional(),
});

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required').max(64),
  password: z.string().min(1, 'Password is required').max(128),
});

export const logoutSchema = z
  .object({
    allDevices: z.boolean().optional(),
  })
  .optional();

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(128, 'New password must be at most 128 characters')
    .refine((p) => p.trim().length > 0, 'Password cannot be whitespace only'),
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Password is required').max(128),
});

export const wheelOptionSchema = z.object({
  id: z.string().min(1).max(128),
  label: noControlChars(z.string().max(120)),
  kind: z.enum(['item', 'wheel']),
  linkedWheelId: z.string().min(1).max(128).optional(),
  enabled: z.boolean(),
  weightMode: z.enum(['auto', 'manual']),
  manualWeight: z.number().finite().positive().max(MAX_MANUAL_WEIGHT),
  color: hexColorSchema.optional(),
});

export const spinRecordSchema = z.object({
  id: z.string().min(1).max(128),
  wheelId: z.string().min(1).max(128),
  optionId: z.string().min(1).max(128),
  optionLabel: noControlChars(z.string().min(1).max(120)),
  pathLabels: z.array(noControlChars(z.string().min(1).max(120))).max(16).optional(),
  eliminated: z.boolean().optional(),
  timestamp: z.string().min(1).max(64),
});

export const wheelSchema = z.object({
  id: z.string().min(1).max(128),
  title: noControlChars(z.string().min(1).max(120)),
  description: noControlChars(z.string().max(500)).optional(),
  favorite: z.boolean().optional(),
  rouletteStyle: z.enum(['european', 'american']).optional(),
  staggerRepeat: z.number().int().min(2).max(12).optional(),
  eliminationMode: z.boolean().optional(),
  mysteryMode: z.boolean().optional(),
  cooldownCount: z.number().int().min(0).max(5).optional(),
  recentSpins: z.array(spinRecordSchema).max(20).optional(),
  autoNormalize: z.boolean(),
  skin: wheelSkinIdSchema.optional(),
  paletteId: slicePaletteIdSchema.optional(),
  customAccent: hexColorSchema.optional(),
  spinDurationSec: z.number().finite().positive().max(60),
  removeWinnerAfterSpin: z.boolean(),
  options: z.array(wheelOptionSchema).max(500),
  createdAt: z.string().min(1).max(64),
  updatedAt: z.string().min(1).max(64),
});

export const coinConfigSchema = z.object({
  headsLabel: noControlChars(z.string().min(1).max(40)),
  tailsLabel: noControlChars(z.string().min(1).max(40)),
  skin: coinSkinIdSchema,
});

export const workspacePreferencesSchema = z.object({
  theme: themeIdSchema,
  defaultWheelSkin: wheelSkinIdSchema,
  defaultPalette: slicePaletteIdSchema,
  soundEnabled: z.boolean(),
  soundVolume: z.number().finite().min(0).max(1),
  hapticsEnabled: z.boolean(),
  autoCascadeSubWheels: z.boolean(),
  celebrationEffects: z.boolean(),
});

export const workspaceDataSchema = z
  .object({
    schemaVersion: z.literal(1),
    activeWheelId: z.string().min(1).max(128),
    wheels: z
      .record(z.string().min(1).max(128), wheelSchema)
      .refine((w) => Object.keys(w).length <= 200, {
        message: 'Workspace cannot contain more than 200 wheels',
      }),
    wheelOrder: z.array(z.string().min(1).max(128)).max(200),
    coin: coinConfigSchema,
    dice: diceConfigSchema.optional(),
    draw: drawConfigSchema.optional(),
    preferences: workspacePreferencesSchema,
  })
  .superRefine((data, ctx) => {
    if (!Object.prototype.hasOwnProperty.call(data.wheels, data.activeWheelId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['activeWheelId'],
        message: 'activeWheelId must reference an existing wheel in wheels',
      });
    }

    let totalOptions = 0;
    for (const [key, wheel] of Object.entries(data.wheels)) {
      if (wheel.id !== key) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['wheels', key, 'id'],
          message: `Wheel id "${wheel.id}" does not match map key "${key}"`,
        });
      }
      totalOptions += wheel.options.length;
    }

    if (totalOptions > MAX_WORKSPACE_TOTAL_OPTIONS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['wheels'],
        message: `Workspace cannot exceed ${MAX_WORKSPACE_TOTAL_OPTIONS} total options across all wheels`,
      });
    }
  });

export const saveWorkspaceSchema = z.object({
  workspace: workspaceDataSchema,
  expectedRevision: z.number().int().positive().nullable(),
});

export const shareSnapshotSchema = z
  .object({
    schemaVersion: z.literal(1),
    rootWheelId: z.string().min(1).max(128),
    wheels: z
      .record(z.string().min(1).max(128), wheelSchema)
      .refine((w) => Object.keys(w).length >= 1 && Object.keys(w).length <= 50, {
        message: 'Share snapshot must contain between 1 and 50 wheels',
      }),
    wheelOrder: z.array(z.string().min(1).max(128)).min(1).max(50),
    theme: themeIdSchema,
    defaultWheelSkin: wheelSkinIdSchema,
    defaultPalette: slicePaletteIdSchema,
  })
  .superRefine((data, ctx) => {
    if (!Object.prototype.hasOwnProperty.call(data.wheels, data.rootWheelId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rootWheelId'],
        message: 'rootWheelId must reference an existing wheel in wheels',
      });
    }

    let totalOptions = 0;
    for (const [key, wheel] of Object.entries(data.wheels)) {
      if (wheel.id !== key) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['wheels', key, 'id'],
          message: `Wheel id "${wheel.id}" does not match map key "${key}"`,
        });
      }
      totalOptions += wheel.options.length;
    }

    if (totalOptions > MAX_SHARE_TOTAL_OPTIONS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['wheels'],
        message: `Share snapshot cannot exceed ${MAX_SHARE_TOTAL_OPTIONS} total options across all wheels`,
      });
    }
  });

export const createShareSchema = z.object({
  title: noControlChars(z.string().trim().min(1, 'Title is required').max(120)),
  snapshot: shareSnapshotSchema,
});

export const wofnProfileSchema = z.object({
  apiKey: z
    .string()
    .regex(
      WOFN_API_KEY_REGEX,
      'API key must be 8-256 printable non-whitespace ASCII characters',
    ),
});

export const wofnUrlSchema = z.object({
  url: z.string().trim().url().max(2048),
});

export type WorkspaceDataInput = z.infer<typeof workspaceDataSchema>;
export type ShareSnapshotInput = z.infer<typeof shareSnapshotSchema>;
