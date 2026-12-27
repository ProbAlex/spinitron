export type ThemeId =
  | 'fire-red'
  | 'magic-blue'
  | 'mint-green'
  | 'calm-purple'
  | 'earth-yellow'
  | 'rose-quartz'
  | 'sunset-orange'
  | 'arctic-teal'
  | 'obsidian-mono'
  | 'porcelain-ivory';

export type WheelSkinId =
  | 'grand-roulette'
  | 'marquee-vegas'
  | 'cyber-neon'
  | 'celestial-astrolabe'
  | 'porcelain-brass'
  | 'vinyl-turntable';

export type CoinSkinId =
  | 'royal-mint'
  | 'obsidian-chip'
  | 'neon-token'
  | 'vintage-brass'
  | 'prism-foil';

export type SlicePaletteId =
  | 'theme-harmony'
  | 'casino-alternating'
  | 'jewel-tones'
  | 'tonal-monochrome'
  | 'high-contrast'
  | 'pastel-velvet';

export type NavDestination = 'spin' | 'coin' | 'library';

export type RouletteStyle = 'european' | 'american';

export type WheelCreationType = 'standard' | 'elimination' | 'roulette';

export interface SpinRecord {
  id: string;
  wheelId: string;
  optionId: string;
  optionLabel: string;
  pathLabels?: string[];
  eliminated?: boolean;
  timestamp: string;
}

export interface WheelOption {
  id: string;
  label: string;
  kind: 'item' | 'wheel';
  linkedWheelId?: string;
  enabled: boolean;
  weightMode: 'auto' | 'manual';
  manualWeight: number;
  color?: string;
}

export interface Wheel {
  id: string;
  title: string;
  description?: string;
  favorite?: boolean;
  rouletteStyle?: RouletteStyle;
  staggerRepeat?: number;
  eliminationMode?: boolean;
  mysteryMode?: boolean;
  cooldownCount?: number;
  recentSpins?: SpinRecord[];
  autoNormalize: boolean;
  skin?: WheelSkinId;
  paletteId?: SlicePaletteId;
  customAccent?: string;
  spinDurationSec: number;
  removeWinnerAfterSpin: boolean;
  options: WheelOption[];
  createdAt: string;
  updatedAt: string;
}

export interface CoinConfig {
  headsLabel: string;
  tailsLabel: string;
  skin: CoinSkinId;
}

export interface CoinFlipRecord {
  id: string;
  side: 'heads' | 'tails';
  label: string;
  timestamp: number;
}

export interface WorkspacePreferences {
  theme: ThemeId;
  defaultWheelSkin: WheelSkinId;
  defaultPalette: SlicePaletteId;
  soundEnabled: boolean;
  soundVolume: number;
  hapticsEnabled: boolean;
  autoCascadeSubWheels: boolean;
  celebrationEffects: boolean;
}

export interface WorkspaceData {
  schemaVersion: 1;
  activeWheelId: string;
  wheels: Record<string, Wheel>;
  wheelOrder: string[];
  coin: CoinConfig;
  preferences: WorkspacePreferences;
}

export type SliceStatus =
  | 'active'
  | 'disabled'
  | 'cooldown'
  | 'empty-subwheel'
  | 'cycle'
  | 'missing-subwheel';

export interface ResolvedSlice {
  option: WheelOption;
  pocketKey?: string;
  logicalIndex?: number;
  logicalCount?: number;
  effectiveWeight: number;
  autoWeight: number;
  leafCount: number;
  probability: number;
  percentage: number;
  logicalProbability?: number;
  logicalPercentage?: number;
  startAngle: number;
  endAngle: number;
  status: SliceStatus;
  linkedWheelTitle?: string;
}

export interface LeafOddsEntry {
  key: string;
  optionId: string;
  label: string;
  path: string[];
  wheelIds: string[];
  probability: number;
  percentage: number;
}

export interface SpinHistoryStep {
  wheelId: string;
  wheelTitle: string;
  optionId: string;
  optionLabel: string;
  kind: 'item' | 'wheel';
}

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  createdAt: string;
}

export interface ShareSnapshot {
  schemaVersion: 1;
  rootWheelId: string;
  wheels: Record<string, Wheel>;
  wheelOrder: string[];
  theme: ThemeId;
  defaultWheelSkin: WheelSkinId;
  defaultPalette: SlicePaletteId;
}

export interface SharedWheelResponse {
  slug: string;
  title: string;
  views: number;
  createdAt: string;
  snapshot: ShareSnapshot;
}

export interface BackupDocument {
  format: 'spinitron-backup';
  schemaVersion: 1;
  exportedAt: string;
  workspace: WorkspaceData;
}
