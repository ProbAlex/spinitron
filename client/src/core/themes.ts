import type {
  CardSkinId,
  CoinSkinId,
  DiceSkinId,
  SlicePaletteId,
  ThemeId,
  WheelSkinId,
} from './types';

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  subtitle: string;
  isLight: boolean;
  themeColor: string;
  swatch: string;
  swatchSecondary: string;
  cssVars: {
    bgBase: string;
    bgRadial: string;
    bgSurface: string;
    bgSurfaceElevated: string;
    bgSurfaceHover: string;
    borderSubtle: string;
    borderStrong: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    textOnAccent: string;
    accent: string;
    accentHover: string;
    accentSoft: string;
    accentGlow: string;
    accentInk: string;
    focusRing: string;
    metalLight: string;
    metalMid: string;
    metalDark: string;
    success: string;
    warning: string;
    danger: string;
    dangerBg: string;
    dangerInk: string;
  };
  palettes: Record<SlicePaletteId, string[]>;
}

export const THEMES: Record<ThemeId, ThemeDefinition> = {
  'fire-red': {
    id: 'fire-red',
    name: 'Fire Red',
    subtitle: 'Crimson Roulette',
    isLight: false,
    themeColor: '#16070a',
    swatch: '#d92638',
    swatchSecondary: '#e8b35a',
    cssVars: {
      bgBase: '#16070a',
      bgRadial: '#310d14',
      bgSurface: '#220c10',
      bgSurfaceElevated: '#2d1116',
      bgSurfaceHover: '#39161c',
      borderSubtle: 'rgba(244, 197, 128, 0.15)',
      borderStrong: 'rgba(244, 197, 128, 0.34)',
      textPrimary: '#fdf4ee',
      textSecondary: '#dfbeb6',
      textMuted: '#b78b84',
      textOnAccent: '#fff9f5',
      accent: '#dc2a3c',
      accentHover: '#ef3c4e',
      accentSoft: 'rgba(220, 42, 60, 0.18)',
      accentGlow: 'rgba(220, 42, 60, 0.42)',
      accentInk: '#ffefc2',
      focusRing: '#dca64c',
      metalLight: '#ffefc2',
      metalMid: '#dca64c',
      metalDark: '#7a4b13',
      success: '#34d399',
      warning: '#f5b841',
      danger: '#fb7185',
      dangerBg: '#be123c',
      dangerInk: '#ffffff',
    },
    palettes: {
      'theme-harmony': ['#c72034', '#261117', '#d97a29', '#7d1729', '#e2a33a', '#441620'],
      'casino-alternating': ['#c61e32', '#1d1316', '#c61e32', '#1d1316', '#167a4f', '#1d1316'],
      'jewel-tones': ['#c72034', '#1d6f8a', '#c98827', '#6c2d7c', '#1c7c54', '#a83623'],
      'tonal-monochrome': ['#e03546', '#b81d31', '#8e1627', '#68111e', '#a52635', '#cf4850'],
      'high-contrast': ['#e11d48', '#f59e0b', '#10b981', '#2563eb', '#9333ea', '#06b6d4'],
      'pastel-velvet': ['#e87a87', '#f0b87a', '#d48ab2', '#e59a7a', '#c67d8e', '#f2cf8d'],
    },
  },
  'magic-blue': {
    id: 'magic-blue',
    name: 'Magic Blue',
    subtitle: 'Arcane Sapphire',
    isLight: false,
    themeColor: '#070f21',
    swatch: '#2f7df6',
    swatchSecondary: '#6ee7f9',
    cssVars: {
      bgBase: '#060d1c',
      bgRadial: '#102247',
      bgSurface: '#0c1831',
      bgSurfaceElevated: '#132345',
      bgSurfaceHover: '#1a2f59',
      borderSubtle: 'rgba(138, 198, 255, 0.16)',
      borderStrong: 'rgba(138, 198, 255, 0.36)',
      textPrimary: '#f0f7ff',
      textSecondary: '#b7cde8',
      textMuted: '#88a4c7',
      textOnAccent: '#ffffff',
      accent: '#1d64d8',
      accentHover: '#2b74eb',
      accentSoft: 'rgba(46, 124, 246, 0.2)',
      accentGlow: 'rgba(56, 152, 255, 0.45)',
      accentInk: '#eef7ff',
      focusRing: '#94bbe3',
      metalLight: '#eef7ff',
      metalMid: '#94bbe3',
      metalDark: '#365070',
      success: '#34d399',
      warning: '#fbbf24',
      danger: '#fb7185',
      dangerBg: '#be123c',
      dangerInk: '#ffffff',
    },
    palettes: {
      'theme-harmony': ['#246be0', '#10203d', '#0ea5c6', '#4a43b8', '#3896f2', '#173766'],
      'casino-alternating': ['#246be0', '#101b2e', '#246be0', '#101b2e', '#0d9488', '#101b2e'],
      'jewel-tones': ['#246be0', '#0e8f8a', '#6d3fc0', '#d18b26', '#c2355a', '#1b5599'],
      'tonal-monochrome': ['#3a88ff', '#2167d6', '#174ca8', '#103478', '#2c77eb', '#56a3ff'],
      'high-contrast': ['#2563eb', '#06b6d4', '#f59e0b', '#e11d48', '#10b981', '#8b5cf6'],
      'pastel-velvet': ['#7ab3ff', '#7edce6', '#a399f5', '#82c5f0', '#96b3e8', '#8ee6cf'],
    },
  },
  'mint-green': {
    id: 'mint-green',
    name: 'Mint Green',
    subtitle: 'Monte Carlo Felt',
    isLight: false,
    themeColor: '#061a14',
    swatch: '#1cc894',
    swatchSecondary: '#e9c46a',
    cssVars: {
      bgBase: '#061712',
      bgRadial: '#0e3528',
      bgSurface: '#0b241c',
      bgSurfaceElevated: '#113328',
      bgSurfaceHover: '#174234',
      borderSubtle: 'rgba(136, 232, 198, 0.16)',
      borderStrong: 'rgba(233, 196, 106, 0.36)',
      textPrimary: '#eefdf7',
      textSecondary: '#b4dacb',
      textMuted: '#83b09f',
      textOnAccent: '#031d14',
      accent: '#22c997',
      accentHover: '#3adba9',
      accentSoft: 'rgba(34, 201, 151, 0.18)',
      accentGlow: 'rgba(34, 201, 151, 0.4)',
      accentInk: '#fff0c4',
      focusRing: '#dfb35c',
      metalLight: '#fff0c4',
      metalMid: '#dfb35c',
      metalDark: '#735418',
      success: '#4ade80',
      warning: '#f5be41',
      danger: '#fb7185',
      dangerBg: '#be123c',
      dangerInk: '#ffffff',
    },
    palettes: {
      'theme-harmony': ['#148f6c', '#0e2820', '#d6a444', '#166655', '#27b88c', '#1e4a3d'],
      'casino-alternating': ['#158766', '#101f1b', '#c62839', '#101f1b', '#d4a243', '#101f1b'],
      'jewel-tones': ['#178f6c', '#c73a48', '#c8922d', '#2466a8', '#75419e', '#0f7e8a'],
      'tonal-monochrome': ['#29c496', '#1ba179', '#147d5e', '#0d5943', '#1f8f6e', '#46d4a9'],
      'high-contrast': ['#10b981', '#f59e0b', '#2563eb', '#e11d48', '#8b5cf6', '#06b6d4'],
      'pastel-velvet': ['#77deb8', '#ead08a', '#7fd4d9', '#99e3a8', '#86c9b8', '#f0b690'],
    },
  },
  'calm-purple': {
    id: 'calm-purple',
    name: 'Calm Purple',
    subtitle: 'Velvet Amethyst',
    isLight: false,
    themeColor: '#130c1f',
    swatch: '#9b6dff',
    swatchSecondary: '#e6b8ff',
    cssVars: {
      bgBase: '#110a1c',
      bgRadial: '#25153e',
      bgSurface: '#1a112b',
      bgSurfaceElevated: '#24183b',
      bgSurfaceHover: '#2e1f4c',
      borderSubtle: 'rgba(205, 178, 255, 0.16)',
      borderStrong: 'rgba(205, 178, 255, 0.36)',
      textPrimary: '#f7f3ff',
      textSecondary: '#cbbce6',
      textMuted: '#9e8cbd',
      textOnAccent: '#130724',
      accent: '#a478ff',
      accentHover: '#b692ff',
      accentSoft: 'rgba(164, 120, 255, 0.2)',
      accentGlow: 'rgba(164, 120, 255, 0.42)',
      accentInk: '#f6edff',
      focusRing: '#c6b0e6',
      metalLight: '#f6edff',
      metalMid: '#c6b0e6',
      metalDark: '#5b457d',
      success: '#34d399',
      warning: '#fbbf24',
      danger: '#fb7185',
      dangerBg: '#be123c',
      dangerInk: '#ffffff',
    },
    palettes: {
      'theme-harmony': ['#7b4ee0', '#1d1430', '#b85aa8', '#4c3ca8', '#986cf0', '#332057'],
      'casino-alternating': ['#7d50e0', '#1a1326', '#7d50e0', '#1a1326', '#b85aa8', '#1a1326'],
      'jewel-tones': ['#7c4ee0', '#1c858f', '#c98836', '#c23c77', '#2f63c7', '#258a62'],
      'tonal-monochrome': ['#9e72fa', '#7f50de', '#6138b8', '#46258c', '#8b5ce8', '#b794ff'],
      'high-contrast': ['#8b5cf6', '#ec4899', '#06b6d4', '#f59e0b', '#10b981', '#3b82f6'],
      'pastel-velvet': ['#bda2ff', '#eaa6d6', '#98b8f5', '#d4a6f2', '#a8b0f0', '#f0bfa6'],
    },
  },
  'earth-yellow': {
    id: 'earth-yellow',
    name: 'Earth Yellow',
    subtitle: 'Gilded Ochre',
    isLight: false,
    themeColor: '#1a1308',
    swatch: '#e0a526',
    swatchSecondary: '#f3d17c',
    cssVars: {
      bgBase: '#161006',
      bgRadial: '#30220b',
      bgSurface: '#21180a',
      bgSurfaceElevated: '#2c200e',
      bgSurfaceHover: '#382a13',
      borderSubtle: 'rgba(243, 206, 124, 0.17)',
      borderStrong: 'rgba(243, 206, 124, 0.38)',
      textPrimary: '#fdf8ec',
      textSecondary: '#dfd0b0',
      textMuted: '#b3a07e',
      textOnAccent: '#1c1203',
      accent: '#e4aa2b',
      accentHover: '#f0bc47',
      accentSoft: 'rgba(228, 170, 43, 0.2)',
      accentGlow: 'rgba(228, 170, 43, 0.42)',
      accentInk: '#fff3cf',
      focusRing: '#dfa844',
      metalLight: '#fff3cf',
      metalMid: '#dfa844',
      metalDark: '#754e10',
      success: '#4ade80',
      warning: '#f5b841',
      danger: '#f87171',
      dangerBg: '#be123c',
      dangerInk: '#ffffff',
    },
    palettes: {
      'theme-harmony': ['#c98d1e', '#261c0d', '#9e5423', '#6e7c2f', '#deaa35', '#4a3514'],
      'casino-alternating': ['#cc9121', '#1f170c', '#994722', '#1f170c', '#5e7a34', '#1f170c'],
      'jewel-tones': ['#c98d1e', '#1c7864', '#ad362b', '#2b5e8f', '#783c82', '#647d2a'],
      'tonal-monochrome': ['#e6b13c', '#c78e1e', '#9e6c13', '#734d0d', '#b57f1b', '#f0c462'],
      'high-contrast': ['#eab308', '#dc2626', '#16a34a', '#2563eb', '#9333ea', '#0891b2'],
      'pastel-velvet': ['#f2cf7e', '#e3a57c', '#c4d485', '#ebd99f', '#d9b17c', '#a9cf9d'],
    },
  },
  'rose-quartz': {
    id: 'rose-quartz',
    name: 'Rose Quartz',
    subtitle: 'Blush Velvet',
    isLight: false,
    themeColor: '#1b0b13',
    swatch: '#ec588e',
    swatchSecondary: '#f9c5d5',
    cssVars: {
      bgBase: '#180911',
      bgRadial: '#331223',
      bgSurface: '#240f1a',
      bgSurfaceElevated: '#301523',
      bgSurfaceHover: '#3d1c2d',
      borderSubtle: 'rgba(250, 186, 210, 0.16)',
      borderStrong: 'rgba(250, 186, 210, 0.36)',
      textPrimary: '#fff2f7',
      textSecondary: '#e3bccb',
      textMuted: '#b98ea0',
      textOnAccent: '#1f0612',
      accent: '#f06296',
      accentHover: '#f77ca9',
      accentSoft: 'rgba(240, 98, 150, 0.2)',
      accentGlow: 'rgba(240, 98, 150, 0.42)',
      accentInk: '#ffeef3',
      focusRing: '#e3a8bc',
      metalLight: '#ffeef3',
      metalMid: '#e3a8bc',
      metalDark: '#7a4559',
      success: '#34d399',
      warning: '#fbbf24',
      danger: '#fb7185',
      dangerBg: '#be123c',
      dangerInk: '#ffffff',
    },
    palettes: {
      'theme-harmony': ['#d9467e', '#26101c', '#b6499e', '#e37b6b', '#ee6fa1', '#4f1b36'],
      'casino-alternating': ['#d9467e', '#211019', '#d9467e', '#211019', '#e39b56', '#211019'],
      'jewel-tones': ['#d9467e', '#217c8a', '#c98e2e', '#7645b8', '#228761', '#c74848'],
      'tonal-monochrome': ['#f26b9f', '#d4487d', '#ad3161', '#822047', '#bf3d6f', '#fa8cb6'],
      'high-contrast': ['#ec4899', '#f59e0b', '#06b6d4', '#10b981', '#8b5cf6', '#ef4444'],
      'pastel-velvet': ['#f5a2c2', '#f2b8a2', '#d9a4eb', '#f7bfd6', '#e6a3b7', '#f5d2a2'],
    },
  },
  'sunset-orange': {
    id: 'sunset-orange',
    name: 'Sunset Orange',
    subtitle: 'Tangerine Lounge',
    isLight: false,
    themeColor: '#1b0d07',
    swatch: '#f06b24',
    swatchSecondary: '#ffbe6b',
    cssVars: {
      bgBase: '#180b06',
      bgRadial: '#35180c',
      bgSurface: '#241109',
      bgSurfaceElevated: '#30180d',
      bgSurfaceHover: '#3e2012',
      borderSubtle: 'rgba(255, 194, 138, 0.16)',
      borderStrong: 'rgba(255, 194, 138, 0.36)',
      textPrimary: '#fff6f0',
      textSecondary: '#e5c4b0',
      textMuted: '#ba947e',
      textOnAccent: '#1c0902',
      accent: '#f5762c',
      accentHover: '#ff8c47',
      accentSoft: 'rgba(245, 118, 44, 0.2)',
      accentGlow: 'rgba(245, 118, 44, 0.44)',
      accentInk: '#ffefd9',
      focusRing: '#e39a5b',
      metalLight: '#ffefd9',
      metalMid: '#e39a5b',
      metalDark: '#7a441a',
      success: '#34d399',
      warning: '#fbbf24',
      danger: '#fb7185',
      dangerBg: '#be123c',
      dangerInk: '#ffffff',
    },
    palettes: {
      'theme-harmony': ['#e05d1b', '#26130b', '#d99623', '#b8322e', '#f27d38', '#4f2210'],
      'casino-alternating': ['#e05d1b', '#1f120b', '#e05d1b', '#1f120b', '#d99623', '#1f120b'],
      'jewel-tones': ['#e05d1b', '#177d85', '#c99b24', '#773fa8', '#228759', '#c72c48'],
      'tonal-monochrome': ['#fa843e', '#db621f', '#b34912', '#87340b', '#c75618', '#ffa166'],
      'high-contrast': ['#f97316', '#2563eb', '#10b981', '#e11d48', '#eab308', '#8b5cf6'],
      'pastel-velvet': ['#f7ad7c', '#f5cb84', '#ed968a', '#f2bc91', '#e8a282', '#f7db9e'],
    },
  },
  'arctic-teal': {
    id: 'arctic-teal',
    name: 'Arctic Teal',
    subtitle: 'Deep Lagoon',
    isLight: false,
    themeColor: '#06161b',
    swatch: '#14b8c4',
    swatchSecondary: '#86eff5',
    cssVars: {
      bgBase: '#051318',
      bgRadial: '#0b2c36',
      bgSurface: '#0a1f26',
      bgSurfaceElevated: '#102b34',
      bgSurfaceHover: '#163844',
      borderSubtle: 'rgba(134, 232, 240, 0.16)',
      borderStrong: 'rgba(134, 232, 240, 0.36)',
      textPrimary: '#eefcff',
      textSecondary: '#b2d8e0',
      textMuted: '#7eaab5',
      textOnAccent: '#021a1e',
      accent: '#18c2ce',
      accentHover: '#34d4df',
      accentSoft: 'rgba(24, 194, 206, 0.19)',
      accentGlow: 'rgba(24, 194, 206, 0.42)',
      accentInk: '#e8fbff',
      focusRing: '#8fcad4',
      metalLight: '#e8fbff',
      metalMid: '#8fcad4',
      metalDark: '#305c66',
      success: '#34d399',
      warning: '#fbbf24',
      danger: '#fb7185',
      dangerBg: '#be123c',
      dangerInk: '#ffffff',
    },
    palettes: {
      'theme-harmony': ['#0f98a6', '#0c232b', '#1b73a8', '#1aa88a', '#2ec4d1', '#154454'],
      'casino-alternating': ['#0f98a6', '#0c1d24', '#0f98a6', '#0c1d24', '#d69c38', '#0c1d24'],
      'jewel-tones': ['#0f98a6', '#c9435c', '#d19728', '#5c4bc4', '#228c66', '#2167b8'],
      'tonal-monochrome': ['#2bc4d1', '#149ca8', '#0c7882', '#08565e', '#1a8b96', '#56d7e3'],
      'high-contrast': ['#06b6d4', '#f59e0b', '#e11d48', '#10b981', '#8b5cf6', '#3b82f6'],
      'pastel-velvet': ['#7adce3', '#84cfed', '#84e3c5', '#96cde8', '#7accd1', '#a6e8e0'],
    },
  },
  'obsidian-mono': {
    id: 'obsidian-mono',
    name: 'Obsidian Mono',
    subtitle: 'Tuxedo Noir',
    isLight: false,
    themeColor: '#0c0c0e',
    swatch: '#e4e4ea',
    swatchSecondary: '#8e8e9c',
    cssVars: {
      bgBase: '#0a0a0c',
      bgRadial: '#1d1d22',
      bgSurface: '#141418',
      bgSurfaceElevated: '#1d1d23',
      bgSurfaceHover: '#27272f',
      borderSubtle: 'rgba(235, 235, 245, 0.14)',
      borderStrong: 'rgba(235, 235, 245, 0.34)',
      textPrimary: '#f7f7fa',
      textSecondary: '#c7c7d1',
      textMuted: '#9494a3',
      textOnAccent: '#0b0b0d',
      accent: '#ececf2',
      accentHover: '#ffffff',
      accentSoft: 'rgba(236, 236, 242, 0.14)',
      accentGlow: 'rgba(236, 236, 242, 0.28)',
      accentInk: '#ffffff',
      focusRing: '#b5b5c2',
      metalLight: '#ffffff',
      metalMid: '#b5b5c2',
      metalDark: '#4a4a54',
      success: '#34d399',
      warning: '#fbbf24',
      danger: '#fb7185',
      dangerBg: '#be123c',
      dangerInk: '#ffffff',
    },
    palettes: {
      'theme-harmony': ['#3b3b45', '#1a1a20', '#585866', '#292930', '#767687', '#141418'],
      'casino-alternating': ['#d9d9e3', '#1c1c22', '#70707e', '#1c1c22', '#c82337', '#1c1c22'],
      'jewel-tones': ['#c72b3e', '#2768c7', '#c99326', '#1c8564', '#7b46b8', '#0f8694'],
      'tonal-monochrome': ['#8e8e9c', '#6c6c7a', '#4e4e59', '#34343d', '#5c5c69', '#a8a8b8'],
      'high-contrast': ['#f4f4f8', '#18181c', '#ef4444', '#3b82f6', '#eab308', '#10b981'],
      'pastel-velvet': ['#d4d4de', '#b8b8c7', '#9e9eaf', '#c7c7d4', '#adadc0', '#e3e3ec'],
    },
  },
  'porcelain-ivory': {
    id: 'porcelain-ivory',
    name: 'Porcelain Ivory',
    subtitle: 'Daylight Parlor',
    isLight: true,
    themeColor: '#f6f1e7',
    swatch: '#9f2334',
    swatchSecondary: '#c69334',
    cssVars: {
      bgBase: '#f5efe4',
      bgRadial: '#fffaf0',
      bgSurface: '#fffcf7',
      bgSurfaceElevated: '#f0e7d8',
      bgSurfaceHover: '#e7dbc7',
      borderSubtle: 'rgba(72, 49, 28, 0.14)',
      borderStrong: 'rgba(72, 49, 28, 0.44)',
      textPrimary: '#1f1610',
      textSecondary: '#544234',
      textMuted: '#756050',
      textOnAccent: '#fffaf5',
      accent: '#a81f32',
      accentHover: '#c4273d',
      accentSoft: 'rgba(168, 31, 50, 0.12)',
      accentGlow: 'rgba(168, 31, 50, 0.28)',
      accentInk: '#7c1625',
      focusRing: '#a81f32',
      metalLight: '#f8df9b',
      metalMid: '#c48f32',
      metalDark: '#6b4710',
      success: '#146c34',
      warning: '#9a4408',
      danger: '#be123c',
      dangerBg: '#be123c',
      dangerInk: '#ffffff',
    },
    palettes: {
      'theme-harmony': ['#a82034', '#263847', '#c98e27', '#1d6b56', '#7b3254', '#c95c2d'],
      'casino-alternating': ['#b51f33', '#232022', '#b51f33', '#232022', '#177554', '#232022'],
      'jewel-tones': ['#a82034', '#1d648f', '#c2871e', '#65358c', '#187555', '#b54922'],
      'tonal-monochrome': ['#c72c41', '#9e1c2e', '#751322', '#d95763', '#b32437', '#540e19'],
      'high-contrast': ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0891b2'],
      'pastel-velvet': ['#e89ba5', '#ecc489', '#8fcbb8', '#9ebde8', '#c6a5e3', '#ebb196'],
    },
  },
};

export const THEME_LIST: ThemeDefinition[] = Object.values(THEMES);

export interface WheelSkinMeta {
  id: WheelSkinId;
  name: string;
  tagline: string;
}

export const WHEEL_SKINS: WheelSkinMeta[] = [
  {
    id: 'grand-roulette',
    name: 'Grand Roulette',
    tagline: 'Polished mahogany bowl, beveled brass frets, knurled turret',
  },
  {
    id: 'marquee-vegas',
    name: 'Marquee Vegas',
    tagline: 'Chasing incandescent marquee bulbs and sunburst medallion',
  },
  {
    id: 'cyber-neon',
    name: 'Cyber Neon',
    tagline: 'Smoked glass sectors, laser edge filaments, degree HUD ring',
  },
  {
    id: 'celestial-astrolabe',
    name: 'Celestial Astrolabe',
    tagline: 'Engraved astronomical rings, compass rose, gilded spear',
  },
  {
    id: 'porcelain-brass',
    name: 'Porcelain & Brass',
    tagline: 'Matte ceramic wedges, gold-leaf hairlines, blued-steel needle',
  },
  {
    id: 'vinyl-turntable',
    name: 'Vinyl Turntable',
    tagline: 'Micro-groove vinyl sectors, strobe platter, angled tonearm',
  },
];

export interface CoinSkinMeta {
  id: CoinSkinId;
  name: string;
  tagline: string;
}

export const COIN_SKINS: CoinSkinMeta[] = [
  { id: 'royal-mint', name: 'Royal Mint', tagline: 'Brushed 24k gold & deep obsidian reverse' },
  { id: 'obsidian-chip', name: 'Parlor Chip', tagline: 'Weighted clay composite with inlaid edge spots' },
  { id: 'neon-token', name: 'Arcade Token', tagline: 'Dark anodized alloy with laser-etched glow' },
  { id: 'vintage-brass', name: 'Heirloom Brass', tagline: 'Weathered antique bronze with compass engraving' },
  { id: 'prism-foil', name: 'Silver Prism', tagline: 'Polished sterling silver with iridescent sheen' },
];

export interface DiceSkinMeta {
  id: DiceSkinId;
  name: string;
  tagline: string;
  swatch: string;
  swatchEdge: string;
}

export const DICE_SKINS: DiceSkinMeta[] = [
  {
    id: 'casino-ivory',
    name: 'Casino Ivory',
    tagline: 'Cream parlor resin with recessed ebony & crimson pips',
    swatch: '#f6efe2',
    swatchEdge: '#b82534',
  },
  {
    id: 'obsidian-gold',
    name: 'Obsidian & Gold',
    tagline: 'Matte onyx facets with engraved molten gold numerals',
    swatch: '#19171d',
    swatchEdge: '#e6b858',
  },
  {
    id: 'ruby-acrylic',
    name: 'Vegas Ruby',
    tagline: 'Precision crimson acrylic with crisp white indices',
    swatch: '#b91c2e',
    swatchEdge: '#fff5f5',
  },
  {
    id: 'emerald-jade',
    name: 'Imperial Jade',
    tagline: 'Polished deep emerald stone with warm brass edges',
    swatch: '#0f6a48',
    swatchEdge: '#f1cf7a',
  },
  {
    id: 'cyber-prism',
    name: 'Cyber Prism',
    tagline: 'Smoked glass body with luminous theme-accent wireframes',
    swatch: '#0d1526',
    swatchEdge: '#38bdf8',
  },
];

export interface CardSkinMeta {
  id: CardSkinId;
  name: string;
  tagline: string;
  swatchBack: string;
  swatchTrim: string;
}

export const CARD_SKINS: CardSkinMeta[] = [
  {
    id: 'royal-parlor',
    name: 'Grand Parlor',
    tagline: 'Warm linen stock with crimson & gold diamond filigree',
    swatchBack: '#7f1625',
    swatchTrim: '#e8c16d',
  },
  {
    id: 'obsidian-foil',
    name: 'Obsidian Foil',
    tagline: 'Matte jet-black stock with Art Deco metallic foil faces',
    swatchBack: '#15141a',
    swatchTrim: '#dfb15b',
  },
  {
    id: 'casino-linen',
    name: 'Casino Linen',
    tagline: 'Crisp tournament white stock with classic navy lattice back',
    swatchBack: '#16376b',
    swatchTrim: '#f3f6fb',
  },
  {
    id: 'celestial-gilt',
    name: 'Celestial Gilt',
    tagline: 'Midnight indigo astrolabe back & gilded parchment faces',
    swatchBack: '#1c1842',
    swatchTrim: '#f3d485',
  },
  {
    id: 'neon-holo',
    name: 'Neon Holo',
    tagline: 'Dark glass cards with theme-glow neon borders & grid back',
    swatchBack: '#0a1220',
    swatchTrim: '#38bdf8',
  },
];

export interface SlicePaletteMeta {
  id: SlicePaletteId;
  name: string;
}

export const SLICE_PALETTES: SlicePaletteMeta[] = [
  { id: 'theme-harmony', name: 'Theme Harmony' },
  { id: 'casino-alternating', name: 'Casino Alternating' },
  { id: 'jewel-tones', name: 'Jewel Tones' },
  { id: 'tonal-monochrome', name: 'Tonal Monochrome' },
  { id: 'high-contrast', name: 'High Contrast' },
  { id: 'pastel-velvet', name: 'Velvet Pastel' },
];

export function isValidHexColor(hex: string | undefined): hex is string {
  return typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex);
}

/**
 * Computes WCAG relative luminance of a #RRGGBB color.
 */
export function hexLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lA = hexLuminance(hexA);
  const lB = hexLuminance(hexB);
  const hi = Math.max(lA, lB);
  const lo = Math.min(lA, lB);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Picks high-contrast foreground text color for any slice background hex.
 */
export function getReadableSliceTextColor(bgHex: string): string {
  if (!isValidHexColor(bgHex)) return '#fdfaf5';
  const darkInk = '#140e0d';
  const lightInk = '#fdfaf5';
  return contrastRatio(bgHex, darkInk) >= contrastRatio(bgHex, lightInk)
    ? darkInk
    : lightInk;
}

/**
 * Resolves the fill color for a slice index given theme, palette, and optional custom override.
 */
export function resolveSliceColor(
  themeId: ThemeId,
  paletteId: SlicePaletteId,
  sliceIndex: number,
  totalSlices: number,
  customColor?: string,
): string {
  if (isValidHexColor(customColor)) return customColor;
  const theme = THEMES[themeId] ?? THEMES['fire-red'];
  const palette = theme.palettes[paletteId] ?? theme.palettes['theme-harmony'];
  if (palette.length === 0) return '#c72034';

  // Avoid adjacent first-and-last slice collision when possible
  let idx = sliceIndex % palette.length;
  if (
    totalSlices > 2 &&
    sliceIndex === totalSlices - 1 &&
    idx === 0 &&
    palette.length > 2
  ) {
    idx = Math.min(2, palette.length - 1);
  }
  return palette[idx] ?? '#c72034';
}

export function applyThemeToDocument(themeId: ThemeId): void {
  if (typeof document === 'undefined') return;
  const theme = THEMES[themeId] ?? THEMES['fire-red'];
  const root = document.documentElement;
  root.setAttribute('data-theme', theme.id);
  root.style.colorScheme = theme.isLight ? 'light' : 'dark';

  const v = theme.cssVars;
  root.style.setProperty('--bg-base', v.bgBase);
  root.style.setProperty('--bg-radial', v.bgRadial);
  root.style.setProperty('--bg-surface', v.bgSurface);
  root.style.setProperty('--bg-surface-elevated', v.bgSurfaceElevated);
  root.style.setProperty('--bg-surface-hover', v.bgSurfaceHover);
  root.style.setProperty('--border-subtle', v.borderSubtle);
  root.style.setProperty('--border-strong', v.borderStrong);
  root.style.setProperty('--text-primary', v.textPrimary);
  root.style.setProperty('--text-secondary', v.textSecondary);
  root.style.setProperty('--text-muted', v.textMuted);
  root.style.setProperty('--text-on-accent', v.textOnAccent);
  root.style.setProperty('--accent', v.accent);
  root.style.setProperty('--accent-hover', v.accentHover);
  root.style.setProperty('--accent-soft', v.accentSoft);
  root.style.setProperty('--accent-glow', v.accentGlow);
  root.style.setProperty('--accent-ink', v.accentInk);
  root.style.setProperty('--focus-ring', v.focusRing);
  root.style.setProperty('--metal-light', v.metalLight);
  root.style.setProperty('--metal-mid', v.metalMid);
  root.style.setProperty('--metal-dark', v.metalDark);
  root.style.setProperty('--status-success', v.success);
  root.style.setProperty('--status-warning', v.warning);
  root.style.setProperty('--status-danger', v.danger);
  root.style.setProperty('--danger-bg', v.dangerBg);
  root.style.setProperty('--danger-ink', v.dangerInk);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme.themeColor);
  }
}
