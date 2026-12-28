import type { DiceConfig, DrawConfig, Wheel, WorkspaceData } from './types';

export function createDefaultDiceConfig(): DiceConfig {
  return {
    skin: 'casino-ivory',
    usePipsOnD6: true,
    modifier: 0,
    keepRule: 'sum',
    pool: [
      { id: 'die-init-1', kind: 'd6', sides: 6 },
      { id: 'die-init-2', kind: 'd6', sides: 6 },
    ],
  };
}

export function createDefaultDrawConfig(): DrawConfig {
  return {
    skin: 'royal-parlor',
    deckType: 'standard-52',
    drawCount: 1,
    handCount: 1,
    handNames: ['Hand 1', 'Hand 2', 'Hand 3', 'Hand 4', 'Hand 5', 'Hand 6'],
    dealFaceDown: false,
    autoReshuffle: false,
  };
}

export function createStarterWorkspace(): WorkspaceData {
  const now = new Date().toISOString();

  const thaiWheel: Wheel = {
    id: 'wheel-thai',
    title: 'Thai Spots',
    description: 'Nested sub-category inside Asian cuisine',
    autoNormalize: true,
    spinDurationSec: 4.5,
    removeWinnerAfterSpin: false,
    options: [
      { id: 'opt-thai-1', label: 'Pad Thai House', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'opt-thai-2', label: 'Siam Green Curry', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'opt-thai-3', label: 'Bangkok Street Wok', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
    ],
    createdAt: now,
    updatedAt: now,
  };

  const asianWheel: Wheel = {
    id: 'wheel-asian',
    title: 'Asian Food',
    description: 'Ramen, sushi, and nested Thai options',
    autoNormalize: true,
    spinDurationSec: 4.5,
    removeWinnerAfterSpin: false,
    options: [
      { id: 'opt-as-1', label: 'Tonkotsu Ramen', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'opt-as-2', label: 'Kaiten Sushi', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'opt-as-3', label: 'Korean BBQ', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      {
        id: 'opt-as-4',
        label: 'Thai Spots',
        kind: 'wheel',
        linkedWheelId: 'wheel-thai',
        enabled: true,
        weightMode: 'auto',
        manualWeight: 1,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  const italianWheel: Wheel = {
    id: 'wheel-italian',
    title: 'Italian & Pizza',
    description: 'Wood-fired pizza and fresh pasta',
    autoNormalize: true,
    spinDurationSec: 4.5,
    removeWinnerAfterSpin: false,
    options: [
      { id: 'opt-it-1', label: 'Neapolitan Pizza', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'opt-it-2', label: 'Trattoria Pasta', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'opt-it-3', label: 'Detroit Deep Dish', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
    ],
    createdAt: now,
    updatedAt: now,
  };

  const quickBitesWheel: Wheel = {
    id: 'wheel-quick',
    title: 'Quick Bites',
    description: 'Fast casual picks under 20 minutes',
    autoNormalize: true,
    spinDurationSec: 4.2,
    removeWinnerAfterSpin: false,
    options: [
      { id: 'opt-qb-1', label: 'Smash Burgers', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'opt-qb-2', label: 'Street Tacos', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
    ],
    createdAt: now,
    updatedAt: now,
  };

  // Root Dinner wheel mixes linked sub-wheels (Asian=6 leaves, Italian=3 leaves, Quick=2 leaves)
  // with a normal single option ("Cook at Home"=1 leaf) => 12 equal 8.33% end-to-end leaf outcomes!
  const dinnerWheel: Wheel = {
    id: 'wheel-dinner',
    title: "What's for Dinner?",
    description: 'Categories weighted automatically by total options inside each sub-wheel',
    favorite: true,
    autoNormalize: true,
    spinDurationSec: 5.0,
    removeWinnerAfterSpin: false,
    options: [
      {
        id: 'opt-din-1',
        label: 'Asian Food',
        kind: 'wheel',
        linkedWheelId: 'wheel-asian',
        enabled: true,
        weightMode: 'auto',
        manualWeight: 1,
      },
      {
        id: 'opt-din-2',
        label: 'Italian & Pizza',
        kind: 'wheel',
        linkedWheelId: 'wheel-italian',
        enabled: true,
        weightMode: 'auto',
        manualWeight: 1,
      },
      {
        id: 'opt-din-3',
        label: 'Quick Bites',
        kind: 'wheel',
        linkedWheelId: 'wheel-quick',
        enabled: true,
        weightMode: 'auto',
        manualWeight: 1,
      },
      {
        id: 'opt-din-4',
        label: 'Cook at Home',
        kind: 'item',
        enabled: true,
        weightMode: 'auto',
        manualWeight: 1,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  const movieNightWheel: Wheel = {
    id: 'wheel-movie',
    title: 'Movie Night Genre',
    description: 'Pick tonight’s vibe in one spin',
    favorite: true,
    autoNormalize: true,
    spinDurationSec: 4.8,
    removeWinnerAfterSpin: false,
    options: [
      { id: 'opt-mv-1', label: 'Sci-Fi Thriller', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'opt-mv-2', label: 'Heist Comedy', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'opt-mv-3', label: 'Animated Classic', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'opt-mv-4', label: 'Mystery Noir', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'opt-mv-5', label: 'Documentary', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
      { id: 'opt-mv-6', label: 'Comfort Rewatch', kind: 'item', enabled: true, weightMode: 'auto', manualWeight: 1 },
    ],
    createdAt: now,
    updatedAt: now,
  };

  return {
    schemaVersion: 1,
    activeWheelId: dinnerWheel.id,
    wheels: {
      [dinnerWheel.id]: dinnerWheel,
      [asianWheel.id]: asianWheel,
      [thaiWheel.id]: thaiWheel,
      [italianWheel.id]: italianWheel,
      [quickBitesWheel.id]: quickBitesWheel,
      [movieNightWheel.id]: movieNightWheel,
    },
    wheelOrder: [
      dinnerWheel.id,
      asianWheel.id,
      thaiWheel.id,
      italianWheel.id,
      quickBitesWheel.id,
      movieNightWheel.id,
    ],
    coin: {
      headsLabel: 'YES',
      tailsLabel: 'NO',
      skin: 'royal-mint',
    },
    dice: createDefaultDiceConfig(),
    draw: createDefaultDrawConfig(),
    preferences: {
      theme: 'fire-red',
      defaultWheelSkin: 'grand-roulette',
      defaultPalette: 'theme-harmony',
      soundEnabled: true,
      soundVolume: 0.65,
      hapticsEnabled: true,
      autoCascadeSubWheels: true,
      celebrationEffects: true,
    },
  };
}
