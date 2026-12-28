import { cryptoShuffle } from '../core/probability';
import { resolveSliceColor } from '../core/themes';
import type { DeckTypeId, SlicePaletteId, ThemeId, Wheel } from '../core/types';

export interface DeckMetadata {
  id: DeckTypeId;
  name: string;
  shortName: string;
  cardCountLabel: string;
  description: string;
}

export const DECK_CATALOG: readonly DeckMetadata[] = [
  {
    id: 'standard-52',
    name: 'Classic 52',
    shortName: 'Classic 52',
    cardCountLabel: '52',
    description: 'Standard 52-card French deck (A–K across all four suits)',
  },
  {
    id: 'standard-54',
    name: 'Classic 54 (+ Jokers)',
    shortName: '54 + Jokers',
    cardCountLabel: '54',
    description: 'Standard 52-card deck plus Red and Black Jokers',
  },
  {
    id: 'double-104',
    name: 'Casino Shoe (104)',
    shortName: '104 Shoe',
    cardCountLabel: '104',
    description: 'Two full 52-card French decks shuffled into a single shoe',
  },
  {
    id: 'double-108',
    name: 'Double + Jokers (108)',
    shortName: '108 + Jokers',
    cardCountLabel: '108',
    description: 'Two 52-card decks plus four Jokers for multi-hand tables',
  },
  {
    id: 'loco-108',
    name: 'Loco! (108)',
    shortName: 'Loco! 108',
    cardCountLabel: '108',
    description: '108-card four-color action deck with Skips, Reverses, +2s & Wilds',
  },
  {
    id: 'euchre-24',
    name: 'Short Deck (24)',
    shortName: 'Short 24',
    cardCountLabel: '24',
    description: '9, 10, J, Q, K, and A across all four suits',
  },
  {
    id: 'tarot-22',
    name: 'Major Arcana (22)',
    shortName: 'Major Arcana',
    cardCountLabel: '22',
    description: '0 The Fool through XXI The World with classic keywords',
  },
  {
    id: 'wheel-deck',
    name: 'Library Wheel',
    shortName: 'From Wheel',
    cardCountLabel: 'Custom',
    description: 'Custom deck built from any saved wheel’s enabled options',
  },
] as const;

export const DECK_METADATA_BY_ID: Record<DeckTypeId, DeckMetadata> = {
  'standard-52': DECK_CATALOG[0]!,
  'standard-54': DECK_CATALOG[1]!,
  'double-104': DECK_CATALOG[2]!,
  'double-108': DECK_CATALOG[3]!,
  'loco-108': DECK_CATALOG[4]!,
  'euchre-24': DECK_CATALOG[5]!,
  'tarot-22': DECK_CATALOG[6]!,
  'wheel-deck': DECK_CATALOG[7]!,
};

export function getDeckMetadata(deckType: DeckTypeId): DeckMetadata {
  return DECK_METADATA_BY_ID[deckType] ?? DECK_CATALOG[0]!;
}

export type CardSuit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export type PlayingRank =
  | 'A'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K';

export type LocoColorId = 'crimson' | 'cobalt' | 'emerald' | 'amber';
export type LocoCardColor = LocoColorId | 'wild';
export type LocoAction = 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';
export type LocoValue =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | LocoAction;

export interface LocoColorStyle {
  id: LocoColorId;
  name: string;
  hex: string;
  deepHex: string;
  tintHex: string;
}

export const LOCO_COLORS: Record<LocoColorId, LocoColorStyle> = {
  crimson: {
    id: 'crimson',
    name: 'Crimson',
    hex: '#c92434',
    deepHex: '#8d1320',
    tintHex: '#f56774',
  },
  cobalt: {
    id: 'cobalt',
    name: 'Cobalt',
    hex: '#1d5fd1',
    deepHex: '#103c8c',
    tintHex: '#639cff',
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald',
    hex: '#15804f',
    deepHex: '#0b5231',
    tintHex: '#4bc98d',
  },
  amber: {
    id: 'amber',
    name: 'Amber',
    hex: '#c98a12',
    deepHex: '#8a5b07',
    tintHex: '#f3c155',
  },
};

export const LOCO_COLOR_ORDER: readonly LocoColorId[] = [
  'crimson',
  'cobalt',
  'emerald',
  'amber',
];

interface DrawnCardBase {
  uid: string;
  label: string;
  faceDown: boolean;
}

export interface PlayingDrawnCard extends DrawnCardBase {
  kind: 'playing';
  suit: CardSuit;
  rank: PlayingRank;
  deckCopy: number;
}

export interface JokerDrawnCard extends DrawnCardBase {
  kind: 'joker';
  jokerColor: 'red' | 'black';
  deckCopy: number;
}

export interface LocoDrawnCard extends DrawnCardBase {
  kind: 'loco';
  color: LocoCardColor;
  value: LocoValue;
  action?: LocoAction;
  copyIndex: number;
}

export interface TarotDrawnCard extends DrawnCardBase {
  kind: 'tarot';
  number: number;
  roman: string;
  arcanaName: string;
  subtitle: string;
}

export interface WheelDrawnCard extends DrawnCardBase {
  kind: 'wheel';
  optionId: string;
  wheelId: string;
  wheelTitle: string;
  subtitle: string;
  wheelColor?: string;
  optionIndex: number;
  optionTotal: number;
}

export type DrawnCard =
  | PlayingDrawnCard
  | JokerDrawnCard
  | LocoDrawnCard
  | TarotDrawnCard
  | WheelDrawnCard;

const SUITS: readonly CardSuit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

const STANDARD_RANKS: readonly PlayingRank[] = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
];

const SHORT_DECK_RANKS: readonly PlayingRank[] = ['9', '10', 'J', 'Q', 'K', 'A'];

const SUIT_NAMES: Record<CardSuit, string> = {
  spades: 'Spades',
  hearts: 'Hearts',
  diamonds: 'Diamonds',
  clubs: 'Clubs',
};

const RANK_NAMES: Record<PlayingRank, string> = {
  A: 'Ace',
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
  '10': '10',
  J: 'Jack',
  Q: 'Queen',
  K: 'King',
};

interface MajorArcanaDef {
  number: number;
  roman: string;
  name: string;
  subtitle: string;
}

export const MAJOR_ARCANA: readonly MajorArcanaDef[] = [
  { number: 0, roman: '0', name: 'The Fool', subtitle: 'Beginnings · Leap of Faith' },
  { number: 1, roman: 'I', name: 'The Magician', subtitle: 'Willpower · Craft & Focus' },
  { number: 2, roman: 'II', name: 'The High Priestess', subtitle: 'Intuition · Quiet Knowing' },
  { number: 3, roman: 'III', name: 'The Empress', subtitle: 'Abundance · Creative Nurture' },
  { number: 4, roman: 'IV', name: 'The Emperor', subtitle: 'Structure · Steady Authority' },
  { number: 5, roman: 'V', name: 'The Hierophant', subtitle: 'Tradition · Shared Wisdom' },
  { number: 6, roman: 'VI', name: 'The Lovers', subtitle: 'Harmony · Defining Choice' },
  { number: 7, roman: 'VII', name: 'The Chariot', subtitle: 'Momentum · Determined Drive' },
  { number: 8, roman: 'VIII', name: 'Strength', subtitle: 'Courage · Quiet Resolve' },
  { number: 9, roman: 'IX', name: 'The Hermit', subtitle: 'Solitude · Inner Lantern' },
  { number: 10, roman: 'X', name: 'Wheel of Fortune', subtitle: 'Turning Tide · Serendipity' },
  { number: 11, roman: 'XI', name: 'Justice', subtitle: 'Balance · Clear Truth' },
  { number: 12, roman: 'XII', name: 'The Hanged Man', subtitle: 'Pause · Fresh Perspective' },
  { number: 13, roman: 'XIII', name: 'Death', subtitle: 'Renewal · Chapter Closing' },
  { number: 14, roman: 'XIV', name: 'Temperance', subtitle: 'Alchemy · Measured Flow' },
  { number: 15, roman: 'XV', name: 'The Devil', subtitle: 'Temptation · Breaking Chains' },
  { number: 16, roman: 'XVI', name: 'The Tower', subtitle: 'Upheaval · Sudden Clarity' },
  { number: 17, roman: 'XVII', name: 'The Star', subtitle: 'Hope · Guiding Light' },
  { number: 18, roman: 'XVIII', name: 'The Moon', subtitle: 'Mystery · Dream & Shadow' },
  { number: 19, roman: 'XIX', name: 'The Sun', subtitle: 'Vitality · Radiant Joy' },
  { number: 20, roman: 'XX', name: 'Judgement', subtitle: 'Calling · Higher Renewal' },
  { number: 21, roman: 'XXI', name: 'The World', subtitle: 'Completion · Whole Horizon' },
] as const;

function buildFrenchPlayingCards(
  ranks: readonly PlayingRank[],
  copies: number,
  includeJokers: boolean,
  prefix: string,
): DrawnCard[] {
  const cards: DrawnCard[] = [];

  for (let copy = 1; copy <= copies; copy++) {
    for (const suit of SUITS) {
      for (const rank of ranks) {
        cards.push({
          kind: 'playing',
          uid: `${prefix}:${copy}:${suit}:${rank}`,
          label: `${RANK_NAMES[rank]} of ${SUIT_NAMES[suit]}`,
          faceDown: false,
          suit,
          rank,
          deckCopy: copy,
        });
      }
    }

    if (includeJokers) {
      cards.push({
        kind: 'joker',
        uid: `${prefix}:joker:${copy}:red`,
        label: 'Red Joker',
        faceDown: false,
        jokerColor: 'red',
        deckCopy: copy,
      });
      cards.push({
        kind: 'joker',
        uid: `${prefix}:joker:${copy}:black`,
        label: 'Black Joker',
        faceDown: false,
        jokerColor: 'black',
        deckCopy: copy,
      });
    }
  }

  return cards;
}

const LOCO_NUMBERS_DOUBLE: readonly ('1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9')[] = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
];

const LOCO_COLOR_ACTIONS: readonly {
  action: 'skip' | 'reverse' | 'draw2';
  displayName: string;
}[] = [
  { action: 'skip', displayName: 'Skip' },
  { action: 'reverse', displayName: 'Reverse' },
  { action: 'draw2', displayName: '+2' },
];

function buildLocoDeck(): LocoDrawnCard[] {
  const cards: LocoDrawnCard[] = [];

  for (const colorId of LOCO_COLOR_ORDER) {
    const colorName = LOCO_COLORS[colorId].name;

    // One '0' per color
    cards.push({
      kind: 'loco',
      uid: `loco:${colorId}:0:1`,
      label: `${colorName} 0`,
      faceDown: false,
      color: colorId,
      value: '0',
      copyIndex: 1,
    });

    // Two each of '1'..'9' per color (18 cards)
    for (const num of LOCO_NUMBERS_DOUBLE) {
      for (let copy = 1; copy <= 2; copy++) {
        cards.push({
          kind: 'loco',
          uid: `loco:${colorId}:${num}:${copy}`,
          label: `${colorName} ${num}`,
          faceDown: false,
          color: colorId,
          value: num,
          copyIndex: copy,
        });
      }
    }

    // Two each of Skip, Reverse, and Draw +2 per color (6 cards)
    for (const { action, displayName } of LOCO_COLOR_ACTIONS) {
      for (let copy = 1; copy <= 2; copy++) {
        cards.push({
          kind: 'loco',
          uid: `loco:${colorId}:${action}:${copy}`,
          label: `${colorName} ${displayName}`,
          faceDown: false,
          color: colorId,
          value: action,
          action,
          copyIndex: copy,
        });
      }
    }
  }

  // Four Wild & four Wild +4 cards (8 cards)
  for (let copy = 1; copy <= 4; copy++) {
    cards.push({
      kind: 'loco',
      uid: `loco:wild:wild:${copy}`,
      label: 'Wild',
      faceDown: false,
      color: 'wild',
      value: 'wild',
      action: 'wild',
      copyIndex: copy,
    });
    cards.push({
      kind: 'loco',
      uid: `loco:wild:wild4:${copy}`,
      label: 'Wild +4',
      faceDown: false,
      color: 'wild',
      value: 'wild4',
      action: 'wild4',
      copyIndex: copy,
    });
  }

  return cards;
}

function buildTarotDeck(): TarotDrawnCard[] {
  return MAJOR_ARCANA.map((arcana) => ({
    kind: 'tarot',
    uid: `tarot:${arcana.number}:${arcana.roman}`,
    label: `${arcana.roman} — ${arcana.name}`,
    faceDown: false,
    number: arcana.number,
    roman: arcana.roman,
    arcanaName: arcana.name,
    subtitle: arcana.subtitle,
  }));
}

function resolveSourceWheel(
  wheels?: Record<string, Wheel>,
  sourceWheelId?: string,
): Wheel | null {
  if (!wheels) return null;
  if (sourceWheelId && wheels[sourceWheelId]) {
    return wheels[sourceWheelId]!;
  }
  const all = Object.values(wheels);
  if (all.length === 0) return null;
  return all.find((w) => w.options.some((o) => o.enabled)) ?? all[0] ?? null;
}

function buildWheelDeck(
  wheels?: Record<string, Wheel>,
  sourceWheelId?: string,
  themeId: ThemeId = 'fire-red',
  defaultPalette: SlicePaletteId = 'theme-harmony',
): WheelDrawnCard[] {
  const wheel = resolveSourceWheel(wheels, sourceWheelId);
  if (!wheel) return [];

  const enabledOptions = wheel.options.filter((opt) => opt.enabled);
  const total = enabledOptions.length;
  const paletteId = wheel.paletteId ?? defaultPalette;

  return enabledOptions.map((option, idx) => ({
    kind: 'wheel',
    uid: `wheel:${wheel.id}:${option.id}:${idx}`,
    label: option.label,
    faceDown: false,
    optionId: option.id,
    wheelId: wheel.id,
    wheelTitle: wheel.title,
    subtitle: wheel.title,
    wheelColor: resolveSliceColor(themeId, paletteId, idx, total, option.color),
    optionIndex: idx + 1,
    optionTotal: total,
  }));
}

/**
 * Builds and CSPRNG-shuffles a fresh deck for any of the 8 supported deck types.
 */
export function buildDeck(
  deckType: DeckTypeId,
  wheels?: Record<string, Wheel>,
  sourceWheelId?: string,
  themeId: ThemeId = 'fire-red',
  defaultPalette: SlicePaletteId = 'theme-harmony',
): DrawnCard[] {
  let cards: DrawnCard[];
  switch (deckType) {
    case 'standard-52':
      cards = buildFrenchPlayingCards(STANDARD_RANKS, 1, false, 'std52');
      break;
    case 'standard-54':
      cards = buildFrenchPlayingCards(STANDARD_RANKS, 1, true, 'std54');
      break;
    case 'double-104':
      cards = buildFrenchPlayingCards(STANDARD_RANKS, 2, false, 'dbl104');
      break;
    case 'double-108':
      cards = buildFrenchPlayingCards(STANDARD_RANKS, 2, true, 'dbl108');
      break;
    case 'loco-108':
      cards = buildLocoDeck();
      break;
    case 'euchre-24':
      cards = buildFrenchPlayingCards(SHORT_DECK_RANKS, 1, false, 'short24');
      break;
    case 'tarot-22':
      cards = buildTarotDeck();
      break;
    case 'wheel-deck':
      cards = buildWheelDeck(wheels, sourceWheelId, themeId, defaultPalette);
      break;
    default:
      cards = buildFrenchPlayingCards(STANDARD_RANKS, 1, false, 'std52');
      break;
  }

  return cryptoShuffle(cards);
}

/**
 * CSPRNG-shuffles an existing shoe of cards without mutating the input array.
 */
export function shuffleShoe(shoe: readonly DrawnCard[]): DrawnCard[] {
  return cryptoShuffle(shoe);
}

export interface DrawFromShoeResult {
  drawn: DrawnCard[];
  shoe: DrawnCard[];
  discard: DrawnCard[];
  reshuffled: boolean;
}

/**
 * Draws up to `count` cards from the top of `shoe` (index 0) without replacement.
 * When `autoReshuffle` is true and the shoe runs dry mid-draw, shuffles `discard`
 * back into the shoe via CSPRNG and continues drawing cleanly.
 */
export function drawFromShoe(
  shoe: readonly DrawnCard[],
  discard: readonly DrawnCard[],
  count: number,
  autoReshuffle: boolean,
  dealFaceDown: boolean,
): DrawFromShoeResult {
  const requested = Math.max(0, Math.floor(count));
  let workingShoe: DrawnCard[] = [...shoe];
  let workingDiscard: DrawnCard[] = [...discard];
  const drawn: DrawnCard[] = [];
  let reshuffled = false;

  for (let i = 0; i < requested; i++) {
    if (workingShoe.length === 0) {
      if (autoReshuffle && workingDiscard.length > 0) {
        workingShoe = cryptoShuffle(
          workingDiscard.map((card) => ({ ...card, faceDown: false })),
        );
        workingDiscard = [];
        reshuffled = true;
      } else {
        break;
      }
    }

    const next = workingShoe.shift();
    if (!next) break;
    drawn.push({ ...next, faceDown: dealFaceDown });
  }

  return {
    drawn,
    shoe: workingShoe,
    discard: workingDiscard,
    reshuffled,
  };
}

export interface DealRoundResult {
  dealtByHand: DrawnCard[][];
  shoe: DrawnCard[];
  discard: DrawnCard[];
  reshuffled: boolean;
  totalDealt: number;
}

/**
 * Deals `perHandCount` cards to each of `handCount` active hands in true
 * round-robin rotation (Hand 1 -> Hand 2 -> ... -> Hand N, repeated `perHandCount` rounds).
 */
export function dealRoundToHands(
  shoe: readonly DrawnCard[],
  discard: readonly DrawnCard[],
  handCount: number,
  perHandCount: number,
  autoReshuffle: boolean,
  dealFaceDown: boolean,
): DealRoundResult {
  const hands = Math.max(0, Math.floor(handCount));
  const perHand = Math.max(0, Math.floor(perHandCount));
  const dealtByHand: DrawnCard[][] = Array.from({ length: hands }, () => []);

  let workingShoe: DrawnCard[] = [...shoe];
  let workingDiscard: DrawnCard[] = [...discard];
  let reshuffled = false;
  let totalDealt = 0;

  if (hands === 0 || perHand === 0) {
    return {
      dealtByHand,
      shoe: workingShoe,
      discard: workingDiscard,
      reshuffled: false,
      totalDealt: 0,
    };
  }

  outer: for (let round = 0; round < perHand; round++) {
    for (let handIdx = 0; handIdx < hands; handIdx++) {
      if (workingShoe.length === 0) {
        if (autoReshuffle && workingDiscard.length > 0) {
          workingShoe = cryptoShuffle(
            workingDiscard.map((card) => ({ ...card, faceDown: false })),
          );
          workingDiscard = [];
          reshuffled = true;
        } else {
          break outer;
        }
      }

      const next = workingShoe.shift();
      if (!next) break outer;

      dealtByHand[handIdx]!.push({ ...next, faceDown: dealFaceDown });
      totalDealt += 1;
    }
  }

  return {
    dealtByHand,
    shoe: workingShoe,
    discard: workingDiscard,
    reshuffled,
    totalDealt,
  };
}
