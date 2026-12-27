import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CopyPlus, Eye, Loader2 } from 'lucide-react';
import { fetchSharedWheel } from '../../core/api';
import { applyThemeToDocument } from '../../core/themes';
import type { SharedWheelResponse, Wheel, WorkspaceData } from '../../core/types';
import { useSpinitronStore } from '../../store/useSpinitronStore';
import { LogoMark } from '../ui/LogoMark';
import { WheelStage } from '../wheel/WheelStage';
import { LeafOddsDrawer } from '../wheel/LeafOddsDrawer';

export interface SharedWheelViewProps {
  slug: string;
  onExitShare: () => void;
}

export function SharedWheelView({ slug, onExitShare }: SharedWheelViewProps) {
  const restoreBackup = useSpinitronStore((s) => s.restoreBackup);
  const setActiveWheel = useSpinitronStore((s) => s.setActiveWheel);
  const setNav = useSpinitronStore((s) => s.setNav);
  const pushToast = useSpinitronStore((s) => s.pushToast);

  const [data, setData] = useState<SharedWheelResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [oddsOpen, setOddsOpen] = useState(false);
  const [sessionDisabledByWheel, setSessionDisabledByWheel] = useState<
    Record<string, string[]>
  >({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setSessionDisabledByWheel({});

    fetchSharedWheel(slug)
      .then((res) => {
        if (!active) return;
        setData(res);
        applyThemeToDocument(res.snapshot.theme);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Shared wheel could not be found.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      applyThemeToDocument(useSpinitronStore.getState().workspace.preferences.theme);
    };
  }, [slug]);

  // Apply temporary session removals ("Remove & Spin Again") so Outcome Odds stays live
  const effectiveWheels = useMemo<Record<string, Wheel>>(() => {
    if (!data) return {};
    const base = data.snapshot.wheels;
    const keys = Object.keys(sessionDisabledByWheel);
    if (keys.length === 0) return base;

    const next: Record<string, Wheel> = { ...base };
    for (const wId of keys) {
      const disabledIds = sessionDisabledByWheel[wId];
      const wheel = base[wId];
      if (!wheel || !disabledIds || disabledIds.length === 0) continue;
      const disabledSet = new Set(disabledIds);
      next[wId] = {
        ...wheel,
        options: wheel.options.map((opt) =>
          disabledSet.has(opt.id) ? { ...opt, enabled: false } : opt,
        ),
      };
    }
    return next;
  }, [data, sessionDisabledByWheel]);

  const handleSaveCopy = () => {
    if (!data) return;
    const snap = data.snapshot;
    const currentWs = useSpinitronStore.getState().workspace;
    const syntheticWorkspace: WorkspaceData = {
      schemaVersion: 1,
      activeWheelId: snap.rootWheelId,
      wheels: snap.wheels,
      wheelOrder: snap.wheelOrder,
      coin: currentWs.coin,
      preferences: currentWs.preferences,
    };
    const remappedWheelId = restoreBackup(syntheticWorkspace, 'merge');
    if (remappedWheelId) {
      setActiveWheel(remappedWheelId);
    }
    setNav('spin');
    pushToast(`Saved "${data.title}" to your wheels`, { variant: 'success' });
    onExitShare();
  };

  return (
    <div className="min-h-[100dvh] flex flex-col">
      {/* Compact top bar with the single "Save Copy to My Wheels" CTA */}
      <header
        className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 pt-[calc(0.75rem+var(--safe-top))] backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-base) 82%, transparent)',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={onExitShare}
          className="pressable inline-flex items-center gap-2 cursor-pointer"
        >
          <LogoMark size={30} showWordmark />
        </button>

        <div className="flex items-center gap-2">
          {data && (
            <button
              type="button"
              onClick={handleSaveCopy}
              className="pressable accent-hover inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--text-on-accent)',
              }}
            >
              <CopyPlus className="h-3.5 w-3.5" />
              <span>Save Copy to My Wheels</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExitShare}
            className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Open Spinitron</span>
          </button>
        </div>
      </header>

      {/* Main shared wheel stage */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-6 pb-[calc(2rem+var(--safe-bottom))]">
        {loading ? (
          <div className="flex flex-col items-center gap-3 py-16">
            <Loader2 className="h-7 w-7 animate-spin" style={{ color: 'var(--metal-mid)' }} />
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              Loading shared wheel...
            </p>
          </div>
        ) : error || !data ? (
          <div
            className="max-w-md w-full rounded-2xl border p-6 text-center space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <h1
              className="font-display text-xl font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              Shared Wheel Unavailable
            </h1>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              {error ?? 'This link may have expired or does not exist.'}
            </p>
            <button
              type="button"
              onClick={onExitShare}
              className="pressable accent-hover inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--text-on-accent)',
              }}
            >
              Open Spinitron
            </button>
          </div>
        ) : (
          <div className="w-full max-w-3xl flex flex-col items-center gap-4">
            {/* Shared wheel heading & metadata */}
            <div className="w-full flex flex-col items-center text-center gap-1.5 px-1">
              <h1
                className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em]"
                style={{ color: 'var(--text-primary)' }}
              >
                {data.title}
              </h1>
              <div
                className="flex items-center gap-2 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <span className="inline-flex items-center gap-1 font-mono-num">
                  <Eye className="h-3.5 w-3.5" />
                  {data.views} {data.views === 1 ? 'view' : 'views'}
                </span>
                <span aria-hidden="true">·</span>
                <span>Read-only shared wheel</span>
              </div>
            </div>

            <div className="w-full">
              <WheelStage
                overrideWheels={data.snapshot.wheels}
                rootWheelId={data.snapshot.rootWheelId}
                readOnly
                onOpenLeafOdds={() => setOddsOpen(true)}
                onSessionDisabledChange={setSessionDisabledByWheel}
              />
            </div>

            <LeafOddsDrawer
              open={oddsOpen}
              onClose={() => setOddsOpen(false)}
              wheelId={data.snapshot.rootWheelId}
              wheels={effectiveWheels}
            />
          </div>
        )}
      </main>
    </div>
  );
}
