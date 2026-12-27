import type { SlicePaletteId, WheelSkinId } from './types';

export interface WheelTemplate {
  id: string;
  title: string;
  subtitle: string;
  options: Array<{ label: string; color?: string }>;
  staggerRepeat?: number;
  eliminationMode?: boolean;
  mysteryMode?: boolean;
  skin?: WheelSkinId;
  paletteId?: SlicePaletteId;
}

/**
 * Curated starter templates shown under the dedicated "Templates" section in
 * New Wheel (separate from the 3 core wheel types: Standard, Elimination, True Roulette).
 */
export const WHEEL_TEMPLATES: readonly WheelTemplate[] = [
  {
    id: 'yes-no-maybe',
    title: 'Yes / No / Maybe',
    subtitle: '3 choices · staggered 4x for suspense',
    staggerRepeat: 4,
    options: [
      { label: 'Yes', color: '#15804f' },
      { label: 'No', color: '#c61e32' },
      { label: 'Maybe Later', color: '#c28a1d' },
    ],
  },
  {
    id: 'dinner-picks',
    title: 'Dinner Picks',
    subtitle: '6 crowd-pleaser spots',
    options: [
      { label: 'Pizza' },
      { label: 'Sushi' },
      { label: 'Tacos' },
      { label: 'Burgers' },
      { label: 'Thai Food' },
      { label: 'Pasta' },
    ],
  },
  {
    id: 'who-goes-first',
    title: 'Who Goes First?',
    subtitle: '4 players · ready to rename',
    staggerRepeat: 2,
    options: [
      { label: 'Player 1' },
      { label: 'Player 2' },
      { label: 'Player 3' },
      { label: 'Player 4' },
    ],
  },
  {
    id: 'numbers-1-10',
    title: 'Numbers 1–10',
    subtitle: '10 equal numbered pockets',
    paletteId: 'casino-alternating',
    options: Array.from({ length: 10 }, (_, i) => ({ label: String(i + 1) })),
  },
  {
    id: 'quick-break',
    title: 'Quick Break Activity',
    subtitle: '6 screen-free resets',
    options: [
      { label: 'Walk Outside' },
      { label: 'Stretch' },
      { label: 'Coffee / Tea' },
      { label: 'Power Nap' },
      { label: 'Music Break' },
      { label: 'Hydrate & Snack' },
    ],
  },
  {
    id: 'mystery-date-night',
    title: 'Mystery Night Out',
    subtitle: '6 ideas · Mystery Mode on',
    mysteryMode: true,
    options: [
      { label: 'Bowling' },
      { label: 'Dessert Crawl' },
      { label: 'Arcade' },
      { label: 'Late Movie' },
      { label: 'Board Games' },
      { label: 'Drive & Playlist' },
    ],
  },
] as const;
