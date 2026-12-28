import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Check,
  Eye,
  EyeOff,
  Flame,
  Layers,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { audioEngine, triggerHaptic } from '../../core/audio';
import { createDefaultDrawConfig } from '../../core/starterData';
import { CARD_SKINS } from '../../core/themes';
import type { CardSkinId, DeckTypeId, Wheel } from '../../core/types';
import {
  buildDeck,
  DECK_CATALOG,
  dealRoundToHands,
  drawFromShoe,
  getDeckMetadata,
  shuffleShoe,
  type DrawnCard,
} from '../../engine/cardDecks';
import { useSpinitronStore } from '../../store/useSpinitronStore';
import { DraggableSheet } from '../ui/DraggableSheet';
import { CardBackGraphic, CardSkinSwatch, PlayingCardView } from './PlayingCardView';

const DRAW_COUNT_OPTIONS = [1, 2, 3, 5, 7] as const;
const MAX_HANDS = 6;
const MAX_HAND_NAME_LENGTH = 32;

function createEmptyHands(): DrawnCard[][] {
  return Array.from({ length: MAX_HANDS }, () => []);
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('button, a, [role="button"], [role="switch"]'));
}

function formatDrawnListForAnnouncement(cards: readonly DrawnCard[], dealFaceDown: boolean): string {
  if (cards.length === 0) return 'no cards';
  if (dealFaceDown) {
    return `${cards.length} face-down card${cards.length === 1 ? '' : 's'}`;
  }
  if (cards.length === 1) {
    return cards[0]!.label;
  }
  if (cards.length === 2) {
    return `${cards[0]!.label} and ${cards[1]!.label}`;
  }
  const rest = cards.length - 2;
  return `${cards.length} cards: ${cards[0]!.label}, ${cards[1]!.label}, and ${rest} more`;
}

export function DrawStage() {
  const rawDrawConfig = useSpinitronStore((s) => s.workspace.draw);
  const wheels = useSpinitronStore((s) => s.workspace.wheels);
  const wheelOrder = useSpinitronStore((s) => s.workspace.wheelOrder);
  const themeId = useSpinitronStore((s) => s.workspace.preferences.theme);
  const defaultPalette = useSpinitronStore((s) => s.workspace.preferences.defaultPalette);
  const soundEnabled = useSpinitronStore((s) => s.workspace.preferences.soundEnabled);
  const soundVolume = useSpinitronStore((s) => s.workspace.preferences.soundVolume);
  const hapticsEnabled = useSpinitronStore((s) => s.workspace.preferences.hapticsEnabled);
  const updateDrawConfig = useSpinitronStore((s) => s.updateDrawConfig);

  const drawConfig = useMemo(
    () => rawDrawConfig ?? createDefaultDrawConfig(),
    [rawDrawConfig],
  );

  const orderedWheels = useMemo<Wheel[]>(() => {
    const seen = new Set<string>();
    const list: Wheel[] = [];
    for (const id of wheelOrder) {
      const w = wheels[id];
      if (w) {
        list.push(w);
        seen.add(id);
      }
    }
    for (const w of Object.values(wheels)) {
      if (!seen.has(w.id)) {
        list.push(w);
      }
    }
    return list;
  }, [wheels, wheelOrder]);

  const resolvedSourceWheelId = useMemo<string | undefined>(() => {
    if (drawConfig.sourceWheelId && wheels[drawConfig.sourceWheelId]) {
      return drawConfig.sourceWheelId;
    }
    const withOptions = orderedWheels.find((w) => w.options.some((o) => o.enabled));
    return withOptions?.id ?? orderedWheels[0]?.id;
  }, [drawConfig.sourceWheelId, wheels, orderedWheels]);

  const deckKey =
    drawConfig.deckType === 'wheel-deck'
      ? `wheel-deck:${resolvedSourceWheelId ?? 'none'}`
      : drawConfig.deckType;

  const [shoe, setShoe] = useState<DrawnCard[]>(() =>
    buildDeck(
      drawConfig.deckType,
      wheels,
      resolvedSourceWheelId,
      themeId,
      defaultPalette,
    ),
  );
  const [initialDeckSize, setInitialDeckSize] = useState<number>(() => shoe.length);
  const [discard, setDiscard] = useState<DrawnCard[]>([]);
  const [hands, setHands] = useState<DrawnCard[][]>(() => createEmptyHands());
  const [activeHandIndex, setActiveHandIndex] = useState<number>(0);
  const [recentUids, setRecentUids] = useState<ReadonlySet<string>>(() => new Set());
  const [isDiscardOpen, setIsDiscardOpen] = useState(false);
  const [isShufflingAnim, setIsShufflingAnim] = useState(false);
  const [editingHandIdx, setEditingHandIdx] = useState<number | null>(null);
  const [handNameDraft, setHandNameDraft] = useState('');
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const lastDeckKeyRef = useRef<string>(deckKey);
  const shuffleTimerRef = useRef<number | null>(null);

  const prefsRef = useRef({ soundEnabled, soundVolume, hapticsEnabled });
  prefsRef.current = { soundEnabled, soundVolume, hapticsEnabled };

  const triggerShufflePulse = useCallback(() => {
    if (shuffleTimerRef.current !== null) {
      window.clearTimeout(shuffleTimerRef.current);
    }
    setIsShufflingAnim(true);
    shuffleTimerRef.current = window.setTimeout(() => {
      shuffleTimerRef.current = null;
      setIsShufflingAnim(false);
    }, 240);
  }, []);

  useEffect(() => {
    return () => {
      if (shuffleTimerRef.current !== null) {
        window.clearTimeout(shuffleTimerRef.current);
      }
    };
  }, []);

  // Rebuild fresh shuffled shoe whenever deck type or source wheel changes
  useEffect(() => {
    if (lastDeckKeyRef.current === deckKey) return;
    lastDeckKeyRef.current = deckKey;

    const fresh = buildDeck(
      drawConfig.deckType,
      wheels,
      resolvedSourceWheelId,
      themeId,
      defaultPalette,
    );
    setShoe(fresh);
    setInitialDeckSize(fresh.length);
    setDiscard([]);
    setHands(createEmptyHands());
    setRecentUids(new Set());
    setEditingHandIdx(null);

    const meta = getDeckMetadata(drawConfig.deckType);
    setLiveAnnouncement(
      `Loaded ${meta.name} deck. ${fresh.length} card${fresh.length === 1 ? '' : 's'} ready in shoe.`,
    );
  }, [deckKey, drawConfig.deckType, wheels, resolvedSourceWheelId, themeId, defaultPalette]);

  // Clamp activeHandIndex if persisted handCount shrinks
  useEffect(() => {
    if (activeHandIndex >= drawConfig.handCount) {
      setActiveHandIndex(Math.max(0, drawConfig.handCount - 1));
    }
  }, [activeHandIndex, drawConfig.handCount]);

  const getHandName = useCallback(
    (index: number) => {
      const raw = drawConfig.handNames[index]?.trim();
      return raw || `Hand ${index + 1}`;
    },
    [drawConfig.handNames],
  );

  const handleSelectDeck = (nextDeck: DeckTypeId) => {
    audioEngine.unlock();
    const p = prefsRef.current;

    if (nextDeck === drawConfig.deckType) {
      return;
    }

    const patch: { deckType: DeckTypeId; sourceWheelId?: string } = {
      deckType: nextDeck,
    };
    if (nextDeck === 'wheel-deck' && resolvedSourceWheelId) {
      patch.sourceWheelId = resolvedSourceWheelId;
    }
    updateDrawConfig(patch);
    audioEngine.playCardShuffle(p.soundEnabled, p.soundVolume);
    triggerHaptic(14, p.hapticsEnabled);
    triggerShufflePulse();
  };

  const handleSelectSourceWheel = (wheelId: string) => {
    if (wheelId === resolvedSourceWheelId) return;
    audioEngine.unlock();
    const p = prefsRef.current;
    updateDrawConfig({ deckType: 'wheel-deck', sourceWheelId: wheelId });
    audioEngine.playCardShuffle(p.soundEnabled, p.soundVolume);
    triggerHaptic(12, p.hapticsEnabled);
    triggerShufflePulse();
  };

  const handleDrawToActiveHand = useCallback(() => {
    const targetIdx = Math.min(activeHandIndex, drawConfig.handCount - 1);
    const result = drawFromShoe(
      shoe,
      discard,
      drawConfig.drawCount,
      drawConfig.autoReshuffle,
      drawConfig.dealFaceDown,
    );

    if (result.drawn.length === 0) {
      setLiveAnnouncement(
        discard.length > 0
          ? 'Shoe is empty. Enable auto-reshuffle or return discarded cards to continue.'
          : 'Shoe is empty. Reset the table to deal a fresh deck.',
      );
      return;
    }

    audioEngine.unlock();
    const p = prefsRef.current;
    if (result.reshuffled) {
      audioEngine.playCardShuffle(p.soundEnabled, p.soundVolume);
      triggerShufflePulse();
    }
    audioEngine.playCardDeal(result.drawn.length, p.soundEnabled, p.soundVolume);
    triggerHaptic(result.drawn.length > 1 ? [10, 28, 10] : 10, p.hapticsEnabled);

    setShoe(result.shoe);
    setDiscard(result.discard);
    setHands((prev) =>
      prev.map((hand, idx) =>
        idx === targetIdx ? [...hand, ...result.drawn] : hand,
      ),
    );
    setRecentUids(new Set(result.drawn.map((c) => c.uid)));

    const targetName = getHandName(targetIdx);
    const drawnSummary = formatDrawnListForAnnouncement(
      result.drawn,
      drawConfig.dealFaceDown,
    );
    const reshuffleNote = result.reshuffled ? ' Discard pile reshuffled.' : '';
    setLiveAnnouncement(
      `Drew ${drawnSummary} into ${targetName}. ${result.shoe.length} card${
        result.shoe.length === 1 ? '' : 's'
      } remaining.${reshuffleNote}`,
    );
  }, [
    activeHandIndex,
    drawConfig.handCount,
    drawConfig.drawCount,
    drawConfig.autoReshuffle,
    drawConfig.dealFaceDown,
    shoe,
    discard,
    getHandName,
    triggerShufflePulse,
  ]);

  const handleDealToAllHands = useCallback(() => {
    const result = dealRoundToHands(
      shoe,
      discard,
      drawConfig.handCount,
      drawConfig.drawCount,
      drawConfig.autoReshuffle,
      drawConfig.dealFaceDown,
    );

    if (result.totalDealt === 0) {
      setLiveAnnouncement(
        discard.length > 0
          ? 'Shoe is empty. Enable auto-reshuffle or return discarded cards to deal.'
          : 'Shoe is empty. Reset the table to deal a fresh deck.',
      );
      return;
    }

    audioEngine.unlock();
    const p = prefsRef.current;
    if (result.reshuffled) {
      audioEngine.playCardShuffle(p.soundEnabled, p.soundVolume);
      triggerShufflePulse();
    }
    audioEngine.playCardDeal(result.totalDealt, p.soundEnabled, p.soundVolume);
    triggerHaptic([10, 26, 10, 26, 10], p.hapticsEnabled);

    setShoe(result.shoe);
    setDiscard(result.discard);
    setHands((prev) =>
      prev.map((hand, idx) => {
        const incoming = result.dealtByHand[idx];
        return incoming && incoming.length > 0 ? [...hand, ...incoming] : hand;
      }),
    );
    setRecentUids(new Set(result.dealtByHand.flat().map((c) => c.uid)));

    const reshuffleNote = result.reshuffled ? ' Discard pile reshuffled.' : '';
    setLiveAnnouncement(
      `Dealt ${result.totalDealt} card${result.totalDealt === 1 ? '' : 's'} across ${
        drawConfig.handCount
      } hands. ${result.shoe.length} card${
        result.shoe.length === 1 ? '' : 's'
      } remaining.${reshuffleNote}`,
    );
  }, [
    shoe,
    discard,
    drawConfig.handCount,
    drawConfig.drawCount,
    drawConfig.autoReshuffle,
    drawConfig.dealFaceDown,
    triggerShufflePulse,
  ]);

  const handleShuffleShoe = () => {
    if (shoe.length <= 1) return;
    audioEngine.unlock();
    const p = prefsRef.current;
    audioEngine.playCardShuffle(p.soundEnabled, p.soundVolume);
    triggerHaptic([10, 22, 10], p.hapticsEnabled);
    triggerShufflePulse();

    setShoe((prev) => shuffleShoe(prev));
    setLiveAnnouncement(`Shuffled ${shoe.length} cards remaining in the shoe.`);
  };

  const handleBurnTopCard = () => {
    if (shoe.length === 0) return;
    audioEngine.unlock();
    const p = prefsRef.current;
    audioEngine.playCardFlip(p.soundEnabled, p.soundVolume);
    triggerHaptic(8, p.hapticsEnabled);

    const top = shoe[0]!;
    const burned: DrawnCard = { ...top, faceDown: false };
    const nextRemaining = shoe.length - 1;
    setShoe((prev) => prev.slice(1));
    setDiscard((prev) => [...prev, burned]);
    setLiveAnnouncement(
      `Burned ${burned.label} to discard pile. ${nextRemaining} card${
        nextRemaining === 1 ? '' : 's'
      } remaining.`,
    );
  };

  const handleResetTable = () => {
    audioEngine.unlock();
    const p = prefsRef.current;
    audioEngine.playCardShuffle(p.soundEnabled, p.soundVolume);
    triggerHaptic([12, 24, 12], p.hapticsEnabled);
    triggerShufflePulse();

    const fresh = buildDeck(
      drawConfig.deckType,
      wheels,
      resolvedSourceWheelId,
      themeId,
      defaultPalette,
    );
    setShoe(fresh);
    setInitialDeckSize(fresh.length);
    setDiscard([]);
    setHands(createEmptyHands());
    setRecentUids(new Set());
    setEditingHandIdx(null);
    setLiveAnnouncement(
      `Reset table with a freshly shuffled deck of ${fresh.length} cards.`,
    );
  };

  const handleReturnAllDiscardToShoe = () => {
    if (discard.length === 0) return;
    audioEngine.unlock();
    const p = prefsRef.current;
    audioEngine.playCardShuffle(p.soundEnabled, p.soundVolume);
    triggerHaptic([10, 24, 10], p.hapticsEnabled);
    triggerShufflePulse();

    const returnedCount = discard.length;
    const restored = discard.map((c) => ({ ...c, faceDown: false }));
    setShoe((prev) => shuffleShoe([...prev, ...restored]));
    setDiscard([]);
    setIsDiscardOpen(false);
    setLiveAnnouncement(
      `Returned ${returnedCount} discarded card${
        returnedCount === 1 ? '' : 's'
      } and shuffled the shoe.`,
    );
  };

  const handleReturnSingleDiscard = (uid: string) => {
    const found = discard.find((c) => c.uid === uid);
    if (!found) return;
    audioEngine.unlock();
    const p = prefsRef.current;
    audioEngine.playCardFlip(p.soundEnabled, p.soundVolume);
    triggerHaptic(8, p.hapticsEnabled);

    setDiscard((prev) => prev.filter((c) => c.uid !== uid));
    setShoe((prev) => shuffleShoe([...prev, { ...found, faceDown: false }]));
    setLiveAnnouncement(`Returned ${found.label} to the shoe and shuffled.`);
  };

  const handleFlipCard = (handIdx: number, uid: string) => {
    audioEngine.unlock();
    const p = prefsRef.current;
    audioEngine.playCardFlip(p.soundEnabled, p.soundVolume);
    triggerHaptic(8, p.hapticsEnabled);

    let toggledCard: DrawnCard | null = null;
    setHands((prev) =>
      prev.map((hand, idx) =>
        idx !== handIdx
          ? hand
          : hand.map((card) => {
              if (card.uid !== uid) return card;
              toggledCard = { ...card, faceDown: !card.faceDown };
              return toggledCard;
            }),
      ),
    );
    if (toggledCard) {
      const updated = toggledCard as DrawnCard;
      setLiveAnnouncement(
        updated.faceDown ? 'Flipped card face-down.' : `Revealed ${updated.label}.`,
      );
    }
  };

  const handleDiscardSingleCard = (handIdx: number, uid: string) => {
    const targetHand = hands[handIdx] ?? [];
    const targetCard = targetHand.find((c) => c.uid === uid);
    if (!targetCard) return;

    audioEngine.unlock();
    const p = prefsRef.current;
    audioEngine.playCardFlip(p.soundEnabled, p.soundVolume);
    triggerHaptic(8, p.hapticsEnabled);

    setHands((prev) =>
      prev.map((hand, idx) =>
        idx === handIdx ? hand.filter((c) => c.uid !== uid) : hand,
      ),
    );
    setDiscard((prev) => [...prev, { ...targetCard, faceDown: false }]);
    setLiveAnnouncement(
      `Discarded ${targetCard.faceDown ? 'face-down card' : targetCard.label}.`,
    );
  };

  const handleToggleRevealHand = (handIdx: number) => {
    const targetHand = hands[handIdx] ?? [];
    if (targetHand.length === 0) return;
    const anyFaceDown = targetHand.some((c) => c.faceDown);

    audioEngine.unlock();
    const p = prefsRef.current;
    audioEngine.playCardFlip(p.soundEnabled, p.soundVolume);
    triggerHaptic(10, p.hapticsEnabled);

    setHands((prev) =>
      prev.map((hand, idx) =>
        idx === handIdx
          ? hand.map((card) => ({ ...card, faceDown: !anyFaceDown }))
          : hand,
      ),
    );
    const handName = getHandName(handIdx);
    setLiveAnnouncement(
      anyFaceDown
        ? `Revealed all ${targetHand.length} cards in ${handName}.`
        : `Flipped all ${targetHand.length} cards face-down in ${handName}.`,
    );
  };

  const handleDiscardHand = (handIdx: number) => {
    const targetHand = hands[handIdx] ?? [];
    if (targetHand.length === 0) return;

    audioEngine.unlock();
    const p = prefsRef.current;
    audioEngine.playCardDeal(Math.min(3, targetHand.length), p.soundEnabled, p.soundVolume);
    triggerHaptic(10, p.hapticsEnabled);

    setHands((prev) => prev.map((hand, idx) => (idx === handIdx ? [] : hand)));
    setDiscard((prev) => [
      ...prev,
      ...targetHand.map((card) => ({ ...card, faceDown: false })),
    ]);
    setLiveAnnouncement(
      `Discarded ${targetHand.length} card${targetHand.length === 1 ? '' : 's'} from ${getHandName(
        handIdx,
      )}.`,
    );
  };

  const handleChangeHandCount = (delta: number) => {
    const nextCount = Math.max(1, Math.min(MAX_HANDS, drawConfig.handCount + delta));
    if (nextCount === drawConfig.handCount) return;

    if (nextCount < drawConfig.handCount) {
      // Conserve cards from removed hands into discard pile
      const displaced: DrawnCard[] = [];
      for (let i = nextCount; i < MAX_HANDS; i++) {
        const h = hands[i];
        if (h && h.length > 0) {
          displaced.push(...h.map((c) => ({ ...c, faceDown: false })));
        }
      }
      if (displaced.length > 0) {
        setHands((prev) => prev.map((h, idx) => (idx >= nextCount ? [] : h)));
        setDiscard((prev) => [...prev, ...displaced]);
      }
      if (activeHandIndex >= nextCount) {
        setActiveHandIndex(nextCount - 1);
      }
      if (editingHandIdx !== null && editingHandIdx >= nextCount) {
        setEditingHandIdx(null);
      }
    }

    updateDrawConfig({ handCount: nextCount });
  };

  const startEditingHandName = (idx: number) => {
    setEditingHandIdx(idx);
    setHandNameDraft(getHandName(idx));
  };

  const commitHandName = (idx: number) => {
    const cleaned = handNameDraft.trim().slice(0, MAX_HAND_NAME_LENGTH) || `Hand ${idx + 1}`;
    const nextNames = Array.from({ length: MAX_HANDS }, (_, i) =>
      i === idx ? cleaned : getHandName(i),
    );
    updateDrawConfig({ handNames: nextNames });
    setEditingHandIdx(null);
  };

  const cancelEditingHandName = () => {
    setEditingHandIdx(null);
  };

  const selectCardSkin = (skin: CardSkinId) => {
    updateDrawConfig({ skin });
  };

  // Global Space shortcut (safely ignores inputs, buttons, and open modals/sheets)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code !== 'Space' && event.key !== ' ') return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (isEditableElement(event.target)) return;

      event.preventDefault();
      handleDrawToActiveHand();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDrawToActiveHand]);

  const activeDeckMeta = getDeckMetadata(drawConfig.deckType);
  const canDraw =
    shoe.length > 0 || (drawConfig.autoReshuffle && discard.length > 0);
  const needsManualReshuffle =
    shoe.length === 0 && !drawConfig.autoReshuffle && discard.length > 0;

  const totalOnTable = hands
    .slice(0, drawConfig.handCount)
    .reduce((sum, h) => sum + h.length, 0);

  const stackLayers =
    shoe.length === 0
      ? 0
      : Math.min(5, Math.max(1, Math.ceil((shoe.length / Math.max(1, initialDeckSize)) * 5)));

  const multiHandGridClass =
    drawConfig.handCount === 2 || drawConfig.handCount === 4
      ? 'grid-cols-1 md:grid-cols-2'
      : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3';

  const singleHandCards = hands[0] ?? [];
  const singleHandHasFaceDown = singleHandCards.some((c) => c.faceDown);

  return (
    <section
      aria-label="Card Shoe & Table"
      className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 pt-3 pb-24 sm:px-6 sm:pt-4 lg:pb-10"
    >
      {/* Screen-reader live region */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* 1. Deck Selector Bar */}
      <div
        className="rounded-2xl border p-3 sm:p-3.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Layers
              className="h-4 w-4 shrink-0"
              style={{ color: 'var(--metal-mid)' }}
              aria-hidden="true"
            />
            <h1
              className="font-display text-base sm:text-lg font-semibold tracking-[-0.02em] truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {activeDeckMeta.name}
            </h1>
          </div>
          <p
            className="text-xs truncate max-w-full"
            style={{ color: 'var(--text-muted)' }}
          >
            {activeDeckMeta.description}
          </p>
        </div>

        {/* All 8 Deck Quick Pills */}
        <div
          role="group"
          aria-label="Choose card deck"
          className="flex flex-wrap gap-1.5"
        >
          {DECK_CATALOG.map((deck) => {
            const selected = drawConfig.deckType === deck.id;
            return (
              <button
                key={deck.id}
                type="button"
                aria-pressed={selected}
                onClick={() => handleSelectDeck(deck.id)}
                className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: selected
                    ? 'var(--accent-soft)'
                    : 'var(--bg-surface-elevated)',
                  borderColor: selected ? 'var(--accent)' : 'var(--border-subtle)',
                  color: selected ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                <span>{deck.shortName}</span>
                {deck.id !== 'wheel-deck' && (
                  <span
                    className="font-mono-num text-[10px] opacity-75"
                    style={{ color: selected ? 'var(--accent-ink)' : 'var(--text-muted)' }}
                  >
                    {deck.cardCountLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Source Wheel Picker row (shown when From Wheel deck is active) */}
        {drawConfig.deckType === 'wheel-deck' && (
          <div
            className="mt-3 border-t pt-2.5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="mr-1 text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                Source Wheel
              </span>
              {orderedWheels.length === 0 ? (
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Create a wheel in Library to draw custom cards from it.
                </span>
              ) : (
                orderedWheels.map((wheel) => {
                  const enabledCount = wheel.options.filter((o) => o.enabled).length;
                  const isSelected = wheel.id === resolvedSourceWheelId;
                  return (
                    <button
                      key={wheel.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectSourceWheel(wheel.id)}
                      className="pressable surface-hover inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: isSelected
                          ? 'var(--accent-soft)'
                          : 'transparent',
                        borderColor: isSelected
                          ? 'var(--accent)'
                          : 'var(--border-subtle)',
                        color: isSelected
                          ? 'var(--text-primary)'
                          : 'var(--text-secondary)',
                      }}
                    >
                      <span className="truncate max-w-[160px]">{wheel.title}</span>
                      <span
                        className="font-mono-num shrink-0 rounded-full px-1.5 py-0.5 text-[10px]"
                        style={{
                          backgroundColor: 'var(--bg-surface-elevated)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {enabledCount}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. Shoe & Deal Command Bar */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(280px,340px)_1fr]">
        {/* Visual Stacked Card Shoe Panel */}
        <div
          className="flex flex-col justify-between gap-3.5 rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-4">
            {/* Tactile Layered Card Stack */}
            <button
              type="button"
              onClick={
                canDraw
                  ? handleDrawToActiveHand
                  : needsManualReshuffle
                    ? handleReturnAllDiscardToShoe
                    : undefined
              }
              disabled={!canDraw && !needsManualReshuffle}
              aria-label={
                shoe.length > 0
                  ? `Card shoe with ${shoe.length} of ${initialDeckSize} cards remaining. Press to draw.`
                  : needsManualReshuffle
                    ? `Shoe empty. Press to reshuffle ${discard.length} discarded cards.`
                    : 'Card shoe is empty.'
              }
              className="group relative flex h-[112px] w-[82px] shrink-0 items-center justify-center cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-[11px]"
            >
              {stackLayers > 0 ? (
                <div
                  className="relative h-[104px] w-[74px] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]"
                  style={{
                    transform: isShufflingAnim
                      ? 'translateY(-3px) rotate(-3deg) scale(1.02)'
                      : undefined,
                  }}
                >
                  {/* Physical stacked deck thickness layers */}
                  {Array.from({ length: stackLayers - 1 }, (_, layerIdx) => {
                    const depth = stackLayers - 1 - layerIdx;
                    return (
                      <div
                        key={depth}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-[9px] border"
                        style={{
                          transform: `translate(${depth * 2.2}px, ${depth * 2.2}px)`,
                          backgroundColor: 'var(--bg-surface-elevated)',
                          borderColor: 'var(--border-strong)',
                          opacity: Math.max(0.4, 0.9 - depth * 0.14),
                        }}
                      />
                    );
                  })}

                  {/* Top card back matching active CardSkinId */}
                  <div className="relative z-10 h-full w-full rounded-[9px] transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-active:scale-[0.96] [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-y-0.5">
                    <CardBackGraphic skin={drawConfig.skin} />
                  </div>
                </div>
              ) : (
                <div
                  className="flex h-[104px] w-[74px] flex-col items-center justify-center rounded-[9px] border border-dashed px-1.5 text-center"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-surface-elevated)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <Sparkles className="h-4 w-4 mb-1 opacity-60" aria-hidden="true" />
                  <span className="text-[10px] font-semibold uppercase tracking-wide leading-tight">
                    Empty
                  </span>
                </div>
              )}
            </button>

            {/* Shoe Status Readout */}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span
                className="text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                Card Shoe
              </span>
              <div className="flex items-baseline gap-1.5">
                <span
                  className="font-mono-num text-2xl font-bold tracking-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {shoe.length}
                </span>
                <span
                  className="font-mono-num text-xs font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  / {initialDeckSize} left
                </span>
              </div>
              <div
                className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span className="font-mono-num">{totalOnTable} on table</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{discard.length} discarded</span>
              </div>
            </div>
          </div>

          {/* Shoe Utility Actions */}
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-2">
            <button
              type="button"
              onClick={handleShuffleShoe}
              disabled={shoe.length <= 1}
              className="pressable surface-hover inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <Shuffle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Shuffle</span>
            </button>

            <button
              type="button"
              onClick={handleBurnTopCard}
              disabled={shoe.length === 0}
              className="pressable surface-hover inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Burn Top</span>
            </button>

            <button
              type="button"
              onClick={() => setIsDiscardOpen(true)}
              className="pressable surface-hover inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor:
                  discard.length > 0
                    ? 'var(--accent-soft)'
                    : 'var(--bg-surface-elevated)',
                borderColor:
                  discard.length > 0
                    ? 'var(--border-strong)'
                    : 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <Archive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Discard ({discard.length})</span>
            </button>

            <button
              type="button"
              onClick={handleResetTable}
              className="pressable surface-hover inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Primary Deal & Multi-Hand Control Console */}
        <div
          className="flex flex-col justify-between gap-4 rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {/* Top Row: Draw Count pills + Hand Count stepper */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Draw Count Selector */}
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                Draw Count
              </span>
              <div
                role="group"
                aria-label="Number of cards to draw"
                className="inline-flex items-center gap-1 rounded-xl border p-1"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {DRAW_COUNT_OPTIONS.map((count) => {
                  const selected = drawConfig.drawCount === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => updateDrawConfig({ drawCount: count })}
                      className="pressable font-mono-num min-w-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: selected ? 'var(--accent)' : 'transparent',
                        color: selected
                          ? 'var(--text-on-accent)'
                          : 'var(--text-secondary)',
                      }}
                    >
                      {count}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hand Count Stepper (1..6) */}
            <div className="flex items-center gap-2">
              <span
                className="text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                Hands
              </span>
              <div
                className="inline-flex items-center gap-1 rounded-xl border p-1"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <button
                  type="button"
                  onClick={() => handleChangeHandCount(-1)}
                  disabled={drawConfig.handCount <= 1}
                  aria-label="Decrease number of hands"
                  className="pressable inline-flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span
                  className="font-mono-num min-w-[28px] text-center text-xs font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {drawConfig.handCount}
                </span>
                <button
                  type="button"
                  onClick={() => handleChangeHandCount(1)}
                  disabled={drawConfig.handCount >= MAX_HANDS}
                  aria-label="Increase number of hands"
                  className="pressable inline-flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* Middle Row: Primary Deal CTAs */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="draw-cta"
              onClick={handleDrawToActiveHand}
              disabled={!canDraw}
              className="pressable accent-hover inline-flex min-h-[48px] max-w-full flex-1 sm:flex-initial items-center justify-center gap-2.5 rounded-full px-6 py-3 text-sm font-semibold tracking-wide cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--text-on-accent)',
                boxShadow:
                  '0 8px 24px -6px var(--accent-glow), inset 0 1px 0 rgba(255, 255, 255, 0.22)',
              }}
            >
              <span className="truncate">
                Draw {drawConfig.drawCount} Card{drawConfig.drawCount === 1 ? '' : 's'}
                {drawConfig.handCount > 1 ? ` · ${getHandName(activeHandIndex)}` : ''}
              </span>
              <kbd className="hidden shrink-0 rounded bg-black/15 px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-normal opacity-85 sm:inline-block">
                Space
              </kbd>
            </button>

            {drawConfig.handCount > 1 && (
              <button
                type="button"
                onClick={handleDealToAllHands}
                disabled={!canDraw}
                className="pressable surface-hover inline-flex min-h-[48px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-full border px-5 py-3 text-sm font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Deal {drawConfig.drawCount} to All Hands
                </span>
              </button>
            )}

            {needsManualReshuffle && (
              <button
                type="button"
                onClick={handleReturnAllDiscardToShoe}
                className="pressable surface-hover inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent)',
                  color: 'var(--text-primary)',
                }}
              >
                <Undo2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Reshuffle Discard ({discard.length})</span>
              </button>
            )}
          </div>

          {/* Bottom Row: Deal Face-Down & Auto-Reshuffle toggles */}
          <div
            className="flex flex-wrap items-center gap-2 border-t pt-3"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              role="switch"
              aria-checked={drawConfig.dealFaceDown}
              onClick={() =>
                updateDrawConfig({ dealFaceDown: !drawConfig.dealFaceDown })
              }
              className="pressable surface-hover inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: drawConfig.dealFaceDown
                  ? 'var(--accent-soft)'
                  : 'var(--bg-surface-elevated)',
                borderColor: drawConfig.dealFaceDown
                  ? 'var(--accent)'
                  : 'var(--border-subtle)',
                color: drawConfig.dealFaceDown
                  ? 'var(--text-primary)'
                  : 'var(--text-secondary)',
              }}
            >
              {drawConfig.dealFaceDown ? (
                <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>Deal Face-Down</span>
              <span
                className="font-mono-num text-[10px] font-semibold uppercase"
                style={{
                  color: drawConfig.dealFaceDown
                    ? 'var(--accent-ink)'
                    : 'var(--text-muted)',
                }}
              >
                {drawConfig.dealFaceDown ? 'On' : 'Off'}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={drawConfig.autoReshuffle}
              onClick={() =>
                updateDrawConfig({ autoReshuffle: !drawConfig.autoReshuffle })
              }
              className="pressable surface-hover inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: drawConfig.autoReshuffle
                  ? 'var(--accent-soft)'
                  : 'var(--bg-surface-elevated)',
                borderColor: drawConfig.autoReshuffle
                  ? 'var(--accent)'
                  : 'var(--border-subtle)',
                color: drawConfig.autoReshuffle
                  ? 'var(--text-primary)'
                  : 'var(--text-secondary)',
              }}
            >
              <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Auto-Reshuffle</span>
              <span
                className="font-mono-num text-[10px] font-semibold uppercase"
                style={{
                  color: drawConfig.autoReshuffle
                    ? 'var(--accent-ink)'
                    : 'var(--text-muted)',
                }}
              >
                {drawConfig.autoReshuffle ? 'On' : 'Off'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. Card Table Surface (Single-Hand Felt Spread OR Multi-Hand Grid) */}
      {drawConfig.handCount === 1 ? (
        <div
          className="relative flex min-h-[260px] flex-col rounded-3xl border p-4 sm:min-h-[300px] sm:p-6"
          style={{
            backgroundColor: 'var(--bg-surface)',
            backgroundImage:
              'radial-gradient(ellipse 75% 65% at 50% 45%, var(--accent-soft) 0%, transparent 72%)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {/* Table Header */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {editingHandIdx === 0 ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    commitHandName(0);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={handNameDraft}
                    maxLength={MAX_HAND_NAME_LENGTH}
                    autoFocus
                    aria-label="Rename hand"
                    onChange={(e) => setHandNameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') cancelEditingHandName();
                    }}
                    className="h-8 w-40 rounded-lg border px-2.5 text-sm font-medium"
                    style={{
                      backgroundColor: 'var(--bg-surface-elevated)',
                      borderColor: 'var(--accent)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <button
                    type="submit"
                    aria-label="Save hand name"
                    className="pressable inline-flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--text-on-accent)',
                    }}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={cancelEditingHandName}
                    aria-label="Cancel rename"
                    className="pressable inline-flex h-8 w-8 items-center justify-center rounded-lg border cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </form>
              ) : (
                <>
                  <h2
                    className="font-display text-base font-semibold tracking-tight truncate"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {getHandName(0)}
                  </h2>
                  <button
                    type="button"
                    onClick={() => startEditingHandName(0)}
                    aria-label={`Rename ${getHandName(0)}`}
                    title="Rename hand"
                    className="pressable surface-hover inline-flex h-7 w-7 items-center justify-center rounded-full border cursor-pointer"
                    style={{
                      borderColor: 'transparent',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </>
              )}

              <span
                className="font-mono-num rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {singleHandCards.length} card{singleHandCards.length === 1 ? '' : 's'}
              </span>
            </div>

            {singleHandCards.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggleRevealHand(0)}
                  className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {singleHandHasFaceDown ? (
                    <>
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reveal All</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Flip All</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleDiscardHand(0)}
                  className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface-elevated)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Discard Hand</span>
                </button>
              </div>
            )}
          </div>

          {/* Single-Hand Spread Area */}
          {singleHandCards.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
              <div
                aria-hidden="true"
                className="mb-3 flex h-24 w-[68px] items-center justify-center rounded-xl border border-dashed"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-surface-elevated)',
                }}
              >
                <Layers
                  className="h-5 w-5 opacity-55"
                  style={{ color: 'var(--text-muted)' }}
                />
              </div>
              <p
                className="text-sm font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                {initialDeckSize === 0
                  ? 'Selected wheel has no enabled options.'
                  : 'Table is clear and ready to deal.'}
              </p>
              {initialDeckSize > 0 && (
                <p
                  className="mt-1 text-xs"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Tap the card shoe, click Draw, or press Space. Click any card to flip it.
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-1 flex-wrap items-center justify-center gap-3 sm:gap-4 py-2">
              {singleHandCards.map((card) => (
                <PlayingCardView
                  key={card.uid}
                  card={card}
                  skin={drawConfig.skin}
                  size={singleHandCards.length > 8 ? 'md' : 'lg'}
                  highlightNew={recentUids.has(card.uid)}
                  onFlip={(uid) => handleFlipCard(0, uid)}
                  onDiscard={(uid) => handleDiscardSingleCard(0, uid)}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Multi-Hand Table Grid (2..6 Hands) */
        <div className={`grid gap-3.5 ${multiHandGridClass}`}>
          {Array.from({ length: drawConfig.handCount }, (_, handIdx) => {
            const handCards = hands[handIdx] ?? [];
            const isActiveTarget = handIdx === activeHandIndex;
            const hasFaceDown = handCards.some((c) => c.faceDown);
            const handName = getHandName(handIdx);

            return (
              <div
                key={handIdx}
                className="flex min-h-[210px] flex-col rounded-2xl border transition-[border-color,box-shadow] duration-150"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: isActiveTarget
                    ? 'var(--accent)'
                    : 'var(--border-subtle)',
                  boxShadow: isActiveTarget
                    ? '0 0 0 1px var(--accent), 0 10px 26px -14px var(--accent-glow)'
                    : undefined,
                }}
              >
                {/* Hand Header */}
                <div
                  className="flex items-center justify-between gap-2 rounded-t-[15px] border-b px-3.5 py-2.5"
                  style={{
                    backgroundColor: isActiveTarget
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    {editingHandIdx === handIdx ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          commitHandName(handIdx);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-1"
                      >
                        <input
                          type="text"
                          value={handNameDraft}
                          maxLength={MAX_HAND_NAME_LENGTH}
                          autoFocus
                          aria-label={`Rename ${handName}`}
                          onChange={(e) => setHandNameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') cancelEditingHandName();
                          }}
                          className="h-7 min-w-0 flex-1 rounded-lg border px-2 text-xs font-medium"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--accent)',
                            color: 'var(--text-primary)',
                          }}
                        />
                        <button
                          type="submit"
                          aria-label="Save hand name"
                          className="pressable inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg cursor-pointer"
                          style={{
                            backgroundColor: 'var(--accent)',
                            color: 'var(--text-on-accent)',
                          }}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={cancelEditingHandName}
                          aria-label="Cancel rename"
                          className="pressable inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border cursor-pointer"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setActiveHandIndex(handIdx)}
                          aria-pressed={isActiveTarget}
                          className="flex min-w-0 items-center gap-2 rounded-lg py-0.5 pr-1 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                        >
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{
                              backgroundColor: isActiveTarget
                                ? 'var(--accent)'
                                : 'var(--border-strong)',
                            }}
                          />
                          <span
                            className="font-display text-sm font-semibold tracking-tight truncate"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {handName}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => startEditingHandName(handIdx)}
                          aria-label={`Rename ${handName}`}
                          title="Rename hand"
                          className="pressable surface-hover inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-transparent cursor-pointer"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>

                  {/* Right side: Card count badge & per-hand actions */}
                  <div className="flex shrink-0 items-center gap-1">
                    <span
                      className="font-mono-num rounded-full border px-2 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {handCards.length}
                    </span>

                    {handCards.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggleRevealHand(handIdx)}
                          aria-label={
                            hasFaceDown
                              ? `Reveal all cards in ${handName}`
                              : `Flip all cards face-down in ${handName}`
                          }
                          title={hasFaceDown ? 'Reveal hand' : 'Hide hand'}
                          className="pressable surface-hover inline-flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          {hasFaceDown ? (
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDiscardHand(handIdx)}
                          aria-label={`Discard all cards in ${handName}`}
                          title="Discard hand"
                          className="pressable surface-hover inline-flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Hand Cards Tray */}
                <div
                  onClick={(e) => {
                    if (e.target === e.currentTarget) {
                      setActiveHandIndex(handIdx);
                    }
                  }}
                  className="flex flex-1 flex-wrap content-start items-start gap-2.5 p-3.5"
                >
                  {handCards.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setActiveHandIndex(handIdx)}
                      className="flex h-full min-h-[124px] w-full flex-col items-center justify-center rounded-xl border border-dashed text-center cursor-pointer transition-colors duration-150"
                      style={{
                        borderColor: isActiveTarget
                          ? 'var(--border-strong)'
                          : 'var(--border-subtle)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <span className="text-xs font-medium">
                        {isActiveTarget ? 'Active draw target' : 'Click to select target'}
                      </span>
                    </button>
                  ) : (
                    handCards.map((card) => (
                      <PlayingCardView
                        key={card.uid}
                        card={card}
                        skin={drawConfig.skin}
                        size={drawConfig.handCount >= 4 ? 'sm' : 'md'}
                        highlightNew={recentUids.has(card.uid)}
                        onFlip={(uid) => handleFlipCard(handIdx, uid)}
                        onDiscard={(uid) => handleDiscardSingleCard(handIdx, uid)}
                      />
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Card Skin Selector Strip */}
      <div
        className="rounded-2xl border p-3.5 sm:p-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <span
            className="text-[11px] font-semibold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Card Stock & Back Skin
          </span>
          <span className="hidden sm:inline text-xs" style={{ color: 'var(--text-muted)' }}>
            Click any card on the table to flip it
          </span>
        </div>

        <div
          role="group"
          aria-label="Card skin"
          className="flex flex-wrap gap-1.5"
        >
          {CARD_SKINS.map((skinMeta) => {
            const isSelected = drawConfig.skin === skinMeta.id;
            return (
              <button
                key={skinMeta.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => selectCardSkin(skinMeta.id)}
                title={skinMeta.tagline}
                className="pressable surface-hover inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: isSelected
                    ? 'var(--bg-surface-elevated)'
                    : 'transparent',
                  borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
                  color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                <CardSkinSwatch skin={skinMeta.id} />
                <span>{skinMeta.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Discard Pile Viewer Drawer */}
      <DraggableSheet
        open={isDiscardOpen}
        onClose={() => setIsDiscardOpen(false)}
        title="Discard Pile"
        subtitle={`${discard.length} card${discard.length === 1 ? '' : 's'} discarded`}
        headerAction={
          discard.length > 0 ? (
            <button
              type="button"
              onClick={handleReturnAllDiscardToShoe}
              className="pressable accent-hover inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--text-on-accent)',
              }}
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Return All to Shoe</span>
            </button>
          ) : undefined
        }
      >
        {discard.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Archive
              className="h-8 w-8 mb-3 opacity-45"
              style={{ color: 'var(--text-muted)' }}
              aria-hidden="true"
            />
            <p
              className="text-sm font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Discard pile is empty
            </p>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              Burned cards and discarded hands appear here and can be shuffled back into the shoe anytime.
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-3.5 pt-1">
            {[...discard].reverse().map((card, revIdx) => (
              <div
                key={card.uid}
                className="flex flex-col items-center gap-1.5"
              >
                <PlayingCardView
                  card={{ ...card, faceDown: false }}
                  skin={drawConfig.skin}
                  size="sm"
                  interactive={false}
                />
                <div className="flex items-center gap-1">
                  {revIdx === 0 && (
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent-ink)',
                      }}
                    >
                      Latest
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleReturnSingleDiscard(card.uid)}
                    aria-label={`Return ${card.label} to shoe`}
                    title="Return card to shoe & shuffle"
                    className="pressable surface-hover inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <Undo2 className="h-2.5 w-2.5" aria-hidden="true" />
                    <span>Return</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </DraggableSheet>
    </section>
  );
}
