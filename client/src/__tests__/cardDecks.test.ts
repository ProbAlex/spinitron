import { describe, expect, it } from 'vitest';
import { createStarterWorkspace } from '../core/starterData';
import type { DeckTypeId, Wheel } from '../core/types';
import {
  buildDeck,
  DECK_CATALOG,
  dealRoundToHands,
  drawFromShoe,
  LOCO_COLOR_ORDER,
  type DrawnCard,
  type JokerDrawnCard,
  type LocoDrawnCard,
  type PlayingDrawnCard,
  type TarotDrawnCard,
  type WheelDrawnCard,
} from '../engine/cardDecks';

const ALL_DECK_TYPES: readonly DeckTypeId[] = [
  'standard-52',
  'standard-54',
  'double-104',
  'double-108',
  'loco-108',
  'euchre-24',
  'tarot-22',
  'wheel-deck',
];

function makeCustomWheel(id: string, title: string, labels: Array<{ label: string; enabled: boolean }>): Wheel {
  const now = new Date().toISOString();
  return {
    id,
    title,
    autoNormalize: true,
    spinDurationSec: 4.5,
    removeWinnerAfterSpin: false,
    options: labels.map((entry, idx) => ({
      id: `opt-${id}-${idx}`,
      label: entry.label,
      kind: 'item',
      enabled: entry.enabled,
      weightMode: 'auto',
      manualWeight: 1,
    })),
    createdAt: now,
    updatedAt: now,
  };
}

describe('Card deck builders & catalog integrity', () => {
  it('exposes complete metadata for all 8 deck types', () => {
    expect(DECK_CATALOG).toHaveLength(8);
    expect(DECK_CATALOG.map((d) => d.id)).toEqual(ALL_DECK_TYPES);
    for (const meta of DECK_CATALOG) {
      expect(meta.name.length).toBeGreaterThan(0);
      expect(meta.shortName.length).toBeGreaterThan(0);
      expect(meta.cardCountLabel.length).toBeGreaterThan(0);
      expect(meta.description.length).toBeGreaterThan(0);
    }
  });

  it('builds exact 52-card standard French deck (4 suits × 13 ranks)', () => {
    const deck = buildDeck('standard-52');
    expect(deck).toHaveLength(52);
    expect(deck.every((c) => c.kind === 'playing')).toBe(true);

    const playing = deck as PlayingDrawnCard[];
    const suits = ['spades', 'hearts', 'diamonds', 'clubs'] as const;
    for (const suit of suits) {
      const ofSuit = playing.filter((c) => c.suit === suit);
      expect(ofSuit).toHaveLength(13);
      expect(new Set(ofSuit.map((c) => c.rank)).size).toBe(13);
    }
  });

  it('builds exact 54-card Classic + Jokers deck (52 playing + Red & Black Joker)', () => {
    const deck = buildDeck('standard-54');
    expect(deck).toHaveLength(54);

    const playing = deck.filter((c): c is PlayingDrawnCard => c.kind === 'playing');
    const jokers = deck.filter((c): c is JokerDrawnCard => c.kind === 'joker');
    expect(playing).toHaveLength(52);
    expect(jokers).toHaveLength(2);
    expect(jokers.filter((j) => j.jokerColor === 'red')).toHaveLength(1);
    expect(jokers.filter((j) => j.jokerColor === 'black')).toHaveLength(1);
  });

  it('builds exact 104-card double Casino Shoe (2 copies of each standard card)', () => {
    const deck = buildDeck('double-104');
    expect(deck).toHaveLength(104);
    expect(deck.every((c) => c.kind === 'playing')).toBe(true);

    const counts = new Map<string, number>();
    for (const card of deck as PlayingDrawnCard[]) {
      const key = `${card.suit}:${card.rank}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(counts.size).toBe(52);
    for (const count of counts.values()) {
      expect(count).toBe(2);
    }
  });

  it('builds exact 108-card Double + Jokers deck (104 playing + 4 jokers)', () => {
    const deck = buildDeck('double-108');
    expect(deck).toHaveLength(108);

    const playing = deck.filter((c): c is PlayingDrawnCard => c.kind === 'playing');
    const jokers = deck.filter((c): c is JokerDrawnCard => c.kind === 'joker');
    expect(playing).toHaveLength(104);
    expect(jokers).toHaveLength(4);
    expect(jokers.filter((j) => j.jokerColor === 'red')).toHaveLength(2);
    expect(jokers.filter((j) => j.jokerColor === 'black')).toHaveLength(2);
  });

  it('builds exact 108-card Loco! four-color action deck', () => {
    const deck = buildDeck('loco-108');
    expect(deck).toHaveLength(108);
    expect(deck.every((c) => c.kind === 'loco')).toBe(true);

    const locoCards = deck as LocoDrawnCard[];

    // 4 colors × 25 cards = 100 color cards
    const colorCards = locoCards.filter((c) => c.color !== 'wild');
    expect(colorCards).toHaveLength(100);

    for (const color of LOCO_COLOR_ORDER) {
      const ofColor = locoCards.filter((c) => c.color === color);
      expect(ofColor).toHaveLength(25);
      expect(ofColor.filter((c) => c.value === '0')).toHaveLength(1);
      for (const n of ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const) {
        expect(ofColor.filter((c) => c.value === n)).toHaveLength(2);
      }
      expect(ofColor.filter((c) => c.value === 'skip' && c.action === 'skip')).toHaveLength(2);
      expect(ofColor.filter((c) => c.value === 'reverse' && c.action === 'reverse')).toHaveLength(2);
      expect(ofColor.filter((c) => c.value === 'draw2' && c.action === 'draw2')).toHaveLength(2);
    }

    // 8 wild cards: 4 Wild + 4 Wild +4
    const wilds = locoCards.filter((c) => c.color === 'wild');
    expect(wilds).toHaveLength(8);
    expect(wilds.filter((c) => c.value === 'wild' && c.action === 'wild')).toHaveLength(4);
    expect(wilds.filter((c) => c.value === 'wild4' && c.action === 'wild4')).toHaveLength(4);
  });

  it('builds exact 24-card Short Deck (9, 10, J, Q, K, A across 4 suits)', () => {
    const deck = buildDeck('euchre-24');
    expect(deck).toHaveLength(24);
    expect(deck.every((c) => c.kind === 'playing')).toBe(true);

    const allowedRanks = new Set(['9', '10', 'J', 'Q', 'K', 'A']);
    for (const card of deck as PlayingDrawnCard[]) {
      expect(allowedRanks.has(card.rank)).toBe(true);
    }
  });

  it('builds exact 22-card Major Arcana Tarot deck (0 The Fool through XXI The World)', () => {
    const deck = buildDeck('tarot-22');
    expect(deck).toHaveLength(22);
    expect(deck.every((c) => c.kind === 'tarot')).toBe(true);

    const tarot = deck as TarotDrawnCard[];
    const numbers = tarot.map((c) => c.number).sort((a, b) => a - b);
    expect(numbers).toEqual(Array.from({ length: 22 }, (_, i) => i));

    const fool = tarot.find((c) => c.number === 0);
    const world = tarot.find((c) => c.number === 21);
    expect(fool?.roman).toBe('0');
    expect(fool?.arcanaName).toBe('The Fool');
    expect(world?.roman).toBe('XXI');
    expect(world?.arcanaName).toBe('The World');
    for (const card of tarot) {
      expect(card.roman.length).toBeGreaterThan(0);
      expect(card.subtitle.length).toBeGreaterThan(0);
    }
  });

  it('builds Library Wheel deck matching exact enabled option count', () => {
    const ws = createStarterWorkspace();
    const movieDeck = buildDeck('wheel-deck', ws.wheels, 'wheel-movie');
    expect(movieDeck).toHaveLength(6);
    expect(movieDeck.every((c) => c.kind === 'wheel')).toBe(true);
    expect((movieDeck[0] as WheelDrawnCard).wheelTitle).toBe('Movie Night Genre');

    // Excludes disabled options cleanly
    const mixedWheel = makeCustomWheel('w-mixed', 'Mixed Wheel', [
      { label: 'Alpha', enabled: true },
      { label: 'Beta (Off)', enabled: false },
      { label: 'Gamma', enabled: true },
      { label: 'Delta (Off)', enabled: false },
      { label: 'Epsilon', enabled: true },
    ]);
    const customDeck = buildDeck('wheel-deck', { [mixedWheel.id]: mixedWheel }, mixedWheel.id);
    expect(customDeck).toHaveLength(3);
    expect(customDeck.map((c) => c.label).sort()).toEqual(['Alpha', 'Epsilon', 'Gamma']);
  });

  it('guarantees strictly unique uids across every single deck type', () => {
    const ws = createStarterWorkspace();
    for (const deckType of ALL_DECK_TYPES) {
      const deck = buildDeck(deckType, ws.wheels, 'wheel-movie');
      const uids = new Set(deck.map((c) => c.uid));
      expect(uids.size).toBe(deck.length);
      expect(deck.length).toBeGreaterThan(0);
    }
  });
});

describe('Pure shoe operations (drawFromShoe & dealRoundToHands)', () => {
  it('draws without replacement, respects dealFaceDown, and never mutates input cards', () => {
    const initialShoe = buildDeck('euchre-24');
    const topFiveUids = initialShoe.slice(0, 5).map((c) => c.uid);

    const res = drawFromShoe(initialShoe, [], 5, false, true);
    expect(res.drawn).toHaveLength(5);
    expect(res.shoe).toHaveLength(19);
    expect(res.discard).toHaveLength(0);
    expect(res.reshuffled).toBe(false);

    // Exact top-of-shoe order & dealFaceDown respected
    expect(res.drawn.map((c) => c.uid)).toEqual(topFiveUids);
    expect(res.drawn.every((c) => c.faceDown === true)).toBe(true);

    // Input shoe untouched
    expect(initialShoe).toHaveLength(24);
    expect(initialShoe.every((c) => c.faceDown === false)).toBe(true);

    // Zero overlap between drawn and remaining shoe
    const remainingSet = new Set(res.shoe.map((c) => c.uid));
    for (const card of res.drawn) {
      expect(remainingSet.has(card.uid)).toBe(false);
    }
  });

  it('stops cleanly when shoe runs dry with autoReshuffle disabled', () => {
    const shoe = buildDeck('tarot-22').slice(0, 3);
    const discard = buildDeck('tarot-22').slice(3, 10);

    const res = drawFromShoe(shoe, discard, 7, false, false);
    expect(res.drawn).toHaveLength(3);
    expect(res.shoe).toHaveLength(0);
    expect(res.discard).toHaveLength(7);
    expect(res.reshuffled).toBe(false);
  });

  it('auto-reshuffles discard pile cleanly mid-draw when autoReshuffle is enabled', () => {
    const full = buildDeck('euchre-24');
    const shoe = full.slice(0, 2);
    const discard = full.slice(2, 10).map((c): DrawnCard => ({ ...c, faceDown: true }));

    // Request 5 cards: pulls 2 from shoe, auto-reshuffles 8 from discard, pulls 3 more -> 5 left in shoe
    const res = drawFromShoe(shoe, discard, 5, true, false);
    expect(res.reshuffled).toBe(true);
    expect(res.drawn).toHaveLength(5);
    expect(res.shoe).toHaveLength(5);
    expect(res.discard).toHaveLength(0);

    // First 2 drawn cards come from original shoe; all drawn cards respect dealFaceDown: false
    expect(res.drawn.slice(0, 2).map((c) => c.uid)).toEqual(shoe.map((c) => c.uid));
    expect(res.drawn.every((c) => c.faceDown === false)).toBe(true);
    // Remaining cards in reshuffled shoe are reset to faceDown: false
    expect(res.shoe.every((c) => c.faceDown === false)).toBe(true);

    // Strict card conservation with zero duplicates
    const combinedUids = [...res.drawn, ...res.shoe].map((c) => c.uid);
    expect(new Set(combinedUids).size).toBe(10);
    expect(combinedUids.sort()).toEqual(full.slice(0, 10).map((c) => c.uid).sort());
  });

  it('deals evenly across multiple hands in exact round-robin rotation with zero duplicates', () => {
    const shoe = buildDeck('standard-52');
    const topTwelve = shoe.slice(0, 12).map((c) => c.uid);

    const res = dealRoundToHands(shoe, [], 4, 3, false, true);
    expect(res.dealtByHand).toHaveLength(4);
    expect(res.totalDealt).toBe(12);
    expect(res.shoe).toHaveLength(40);
    expect(res.reshuffled).toBe(false);

    // Verify true round-robin distribution:
    // Hand 0 gets indices 0, 4, 8; Hand 1 gets 1, 5, 9; Hand 2 gets 2, 6, 10; Hand 3 gets 3, 7, 11
    for (let h = 0; h < 4; h++) {
      const hand = res.dealtByHand[h]!;
      expect(hand).toHaveLength(3);
      expect(hand.every((c) => c.faceDown === true)).toBe(true);
      expect(hand.map((c) => c.uid)).toEqual([
        topTwelve[h]!,
        topTwelve[h + 4]!,
        topTwelve[h + 8]!,
      ]);
    }

    // Strict uniqueness across all hands + remaining shoe
    const allUids = [...res.dealtByHand.flat(), ...res.shoe].map((c) => c.uid);
    expect(allUids).toHaveLength(52);
    expect(new Set(allUids).size).toBe(52);
  });

  it('supports mid-deal auto-reshuffle during dealRoundToHands and stops gracefully when exhausted', () => {
    const full = buildDeck('euchre-24');
    const shoe = full.slice(0, 3);
    const discard = full.slice(3, 12);

    // Deal 3 cards each to 3 hands = 9 total (3 from shoe + 6 after auto-reshuffle -> 3 left)
    const reshuffleDeal = dealRoundToHands(shoe, discard, 3, 3, true, false);
    expect(reshuffleDeal.reshuffled).toBe(true);
    expect(reshuffleDeal.totalDealt).toBe(9);
    expect(reshuffleDeal.discard).toHaveLength(0);
    expect(reshuffleDeal.shoe).toHaveLength(3);
    expect(reshuffleDeal.dealtByHand.map((h) => h.length)).toEqual([3, 3, 3]);

    const combined = [...reshuffleDeal.dealtByHand.flat(), ...reshuffleDeal.shoe].map((c) => c.uid);
    expect(new Set(combined).size).toBe(12);

    // Without auto-reshuffle and only 5 cards for 3 hands × 2 rounds: Hand 0 & 1 get 2, Hand 2 gets 1
    const shortShoe = full.slice(0, 5);
    const partial = dealRoundToHands(shortShoe, discard, 3, 2, false, false);
    expect(partial.reshuffled).toBe(false);
    expect(partial.totalDealt).toBe(5);
    expect(partial.shoe).toHaveLength(0);
    expect(partial.dealtByHand.map((h) => h.length)).toEqual([2, 2, 1]);
  });
});
