import { useCallback, useEffect, useState } from 'react';
import { useSpinitronStore } from './store/useSpinitronStore';
import { AppShell } from './components/layout/AppShell';
import { WheelStage } from './components/wheel/WheelStage';
import { WheelSwitcherBar } from './components/wheel/WheelSwitcherBar';
import { OptionsPanel } from './components/wheel/OptionsPanel';
import { LeafOddsDrawer } from './components/wheel/LeafOddsDrawer';
import { SpinHistoryDrawer } from './components/wheel/SpinHistoryDrawer';
import { CoinStage } from './components/coin/CoinStage';
import { DiceStage } from './components/dice/DiceStage';
import { DrawStage } from './components/draw/DrawStage';
import { LibraryView } from './components/library/LibraryView';
import { StudioSheet } from './components/customize/StudioSheet';
import { ImportExportModal } from './components/io/ImportExportModal';
import { SharedWheelView } from './components/share/SharedWheelView';
import { DraggableSheet } from './components/ui/DraggableSheet';
import { ToastContainer } from './components/ui/ToastContainer';

function extractShareSlug(pathname: string): string | null {
  const match = /^\/s\/([a-zA-Z0-9_-]{4,64})\/?$/.exec(pathname);
  return match?.[1] ?? null;
}

export function App() {
  const bootstrap = useSpinitronStore((s) => s.bootstrap);
  const nav = useSpinitronStore((s) => s.nav);
  const activeWheelId = useSpinitronStore((s) => s.workspace.activeWheelId);
  const activeWheel = useSpinitronStore((s) => s.workspace.wheels[s.workspace.activeWheelId]);
  const wheels = useSpinitronStore((s) => s.workspace.wheels);
  const undo = useSpinitronStore((s) => s.undo);

  const [shareSlug, setShareSlug] = useState<string | null>(() =>
    extractShareSlug(window.location.pathname),
  );
  const [desktopOptionsOpen, setDesktopOptionsOpen] = useState(true);
  const [mobileOptionsOpen, setMobileOptionsOpen] = useState(false);
  const [leafOddsOpen, setLeafOddsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  // Hydrate local IndexedDB + check auth session on mount
  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Listen for browser back/forward navigation between / and /s/:slug
  useEffect(() => {
    const onPopState = () => {
      setShareSlug(extractShareSlug(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Global Cmd/Ctrl+Z undo shortcut when not typing in an input and not mid-spin
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      if (useSpinitronStore.getState().isWheelSpinning) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return;
      e.preventDefault();
      undo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo]);

  const handleExitShare = useCallback(() => {
    window.history.pushState({}, '', '/');
    setShareSlug(null);
  }, []);

  // Shared public wheel route (/s/:slug)
  if (shareSlug) {
    return (
      <>
        <SharedWheelView slug={shareSlug} onExitShare={handleExitShare} />
        <ToastContainer />
      </>
    );
  }

  return (
    <>
      <AppShell>
        {nav === 'spin' && activeWheel && (
          <div className="flex-1 flex flex-col lg:flex-row min-h-0">
            {/* Primary Wheel Stage column */}
            <div className="flex-1 flex flex-col items-center justify-start lg:justify-center gap-3 px-3 sm:px-6 pt-3 pb-[calc(6.5rem+var(--safe-bottom))] lg:pb-6 min-w-0">
              <WheelSwitcherBar
                onOpenLeafOdds={() => setLeafOddsOpen(true)}
                onOpenHistory={() => setHistoryOpen(true)}
                onToggleDesktopOptions={() => setDesktopOptionsOpen((o) => !o)}
                desktopOptionsOpen={desktopOptionsOpen}
              />

              <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0">
                <WheelStage
                  onOpenOptions={() => setMobileOptionsOpen(true)}
                  onOpenLeafOdds={() => setLeafOddsOpen(true)}
                  onOpenHistory={() => setHistoryOpen(true)}
                />
              </div>
            </div>

            {/* Desktop / iPad Landscape live OptionsPanel beside the wheel (collapsible for theater mode) */}
            {desktopOptionsOpen && (
              <aside
                aria-label="Wheel options editor"
                className="hidden lg:flex lg:flex-col lg:w-[400px] xl:w-[430px] lg:shrink-0 lg:h-[calc(100dvh-57px)] lg:sticky lg:top-[57px] p-4"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--bg-surface) 74%, transparent)',
                  borderLeft: '1px solid var(--border-subtle)',
                }}
              >
                <OptionsPanel
                  wheelId={activeWheelId}
                  onOpenLeafOdds={() => setLeafOddsOpen(true)}
                />
              </aside>
            )}
          </div>
        )}

        {nav === 'coin' && (
          <div className="flex-1 flex flex-col items-center justify-center px-4 py-5 pb-[calc(6.5rem+var(--safe-bottom))] lg:pb-8">
            <CoinStage />
          </div>
        )}

        {nav === 'dice' && (
          <div className="flex-1 flex flex-col min-h-0">
            <DiceStage />
          </div>
        )}

        {nav === 'draw' && (
          <div className="flex-1 flex flex-col min-h-0">
            <DrawStage />
          </div>
        )}

        {nav === 'library' && <LibraryView />}
      </AppShell>

      {/* Mobile / iPad Portrait Options DraggableSheet */}
      {activeWheel && (
        <DraggableSheet
          open={mobileOptionsOpen}
          onClose={() => setMobileOptionsOpen(false)}
          title={activeWheel.title}
          subtitle={`${activeWheel.options.length} ${
            activeWheel.options.length === 1 ? 'slice' : 'slices'
          } · ${activeWheel.autoNormalize ? 'Auto-Normalized' : 'Custom Weights'}`}
        >
          <OptionsPanel
            wheelId={activeWheelId}
            onOpenLeafOdds={() => {
              setMobileOptionsOpen(false);
              setLeafOddsOpen(true);
            }}
            compact
          />
        </DraggableSheet>
      )}

      {/* Recursive Outcome Odds Breakdown Drawer */}
      {activeWheel && (
        <LeafOddsDrawer
          open={leafOddsOpen}
          onClose={() => setLeafOddsOpen(false)}
          wheelId={activeWheelId}
          wheels={wheels}
        />
      )}

      {/* Per-Wheel Spin History & Recent Pick Cooldown Drawer */}
      {activeWheel && (
        <SpinHistoryDrawer
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          wheelId={activeWheelId}
          wheels={wheels}
        />
      )}

      {/* Global Studio Sheet & Import/Export Sheet */}
      <StudioSheet />
      <ImportExportModal />
      <ToastContainer />
    </>
  );
}

export default App;
