import { useMemo } from 'react';
import { ChevronRight, Clock, Flame, History, Trash2 } from 'lucide-react';
import { DraggableSheet } from '../ui/DraggableSheet';
import { resolveWheelSlices } from '../../core/probability';
import { useSpinitronStore } from '../../store/useSpinitronStore';
import type { Wheel } from '../../core/types';

export interface SpinHistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  wheelId: string;
  wheels: Record<string, Wheel>;
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (!Number.isFinite(diffSec) || diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  return days === 1 ? 'Yesterday' : `${days}d ago`;
}

export function SpinHistoryDrawer({
  open,
  onClose,
  wheelId,
  wheels,
}: SpinHistoryDrawerProps) {
  const wheel = wheels[wheelId];
  const setWheelCooldownCount = useSpinitronStore((s) => s.setWheelCooldownCount);
  const clearWheelSpinHistory = useSpinitronStore((s) => s.clearWheelSpinHistory);

  const recentSpins = wheel?.recentSpins ?? [];
  const cooldownCount = wheel?.cooldownCount ?? 0;

  const cooledOptionIds = useMemo(() => {
    if (!open || !wheel) return new Set<string>();
    const resolved = resolveWheelSlices(wheelId, wheels);
    return new Set(
      resolved.filter((s) => s.status === 'cooldown').map((s) => s.option.id),
    );
  }, [open, wheel, wheelId, wheels]);

  return (
    <DraggableSheet
      open={open}
      onClose={onClose}
      title="Spin History & Cooldown"
      subtitle={
        wheel
          ? `${wheel.title} · ${recentSpins.length} recent ${
              recentSpins.length === 1 ? 'spin' : 'spins'
            }`
          : undefined
      }
      maxWidthClass="lg:max-w-[460px]"
    >
      {!wheel ? null : (
        <div className="space-y-4">
          {/* Cooldown selector ("Not Again Recently") */}
          <div
            className="space-y-2.5 rounded-2xl border p-3.5"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="inline-flex items-center gap-1.5 text-xs font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                <Clock className="h-3.5 w-3.5" style={{ color: 'var(--accent-ink)' }} />
                Not Again Recently (Cooldown)
              </span>
              {cooledOptionIds.size > 0 && (
                <span
                  className="font-mono-num rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-ink)',
                  }}
                >
                  {cooledOptionIds.size} muted
                </span>
              )}
            </div>

            <div
              role="group"
              aria-label="Recent pick cooldown count"
              className="grid grid-cols-4 rounded-xl border p-0.5 gap-0.5"
              style={{
                backgroundColor: 'var(--bg-base)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {[
                { value: 0, label: 'Off' },
                { value: 1, label: 'Last 1' },
                { value: 2, label: 'Last 2' },
                { value: 3, label: 'Last 3' },
              ].map((opt) => {
                const active = cooldownCount === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setWheelCooldownCount(wheelId, opt.value)}
                    className="pressable rounded-lg px-2 py-1.5 text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--bg-surface-elevated)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                      border: active
                        ? '1px solid var(--border-strong)'
                        : '1px solid transparent',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {wheel.eliminationMode
                ? 'Cooldown pauses automatically while Elimination Mode is active.'
                : cooldownCount > 0
                  ? `Automatically skips your last ${cooldownCount} distinct pick${
                      cooldownCount === 1 ? '' : 's'
                    } while keeping at least one option spinnable.`
                  : 'Turn on to temporarily mute recent winners so this wheel avoids repeating picks.'}
            </p>
          </div>

          {/* History list */}
          {recentSpins.length === 0 ? (
            <div
              className="rounded-2xl border p-6 text-center space-y-1.5"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <History className="h-5 w-5 mx-auto opacity-65" aria-hidden="true" />
              <p className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                No spins recorded yet
              </p>
              <p className="text-xs">
                Spin this wheel to keep a synced history of recent outcomes.
              </p>
            </div>
          ) : (
            <>
              <div
                className="divide-y rounded-2xl border overflow-hidden"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {recentSpins.map((rec, idx) => {
                  const isCooled =
                    !rec.eliminated && cooledOptionIds.has(rec.optionId);
                  return (
                    <div
                      key={rec.id}
                      className="flex items-start justify-between gap-3 px-3.5 py-2.5"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="font-mono-num text-[11px]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            #{recentSpins.length - idx}
                          </span>
                          <span
                            className="text-sm font-semibold truncate"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {rec.optionLabel}
                          </span>
                          {rec.eliminated && (
                            <span
                              className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                              style={{
                                backgroundColor: 'var(--danger-bg)',
                                color: 'var(--danger-ink)',
                              }}
                            >
                              <Flame className="h-2.5 w-2.5" aria-hidden="true" />
                              Eliminated
                            </span>
                          )}
                          {isCooled && (
                            <span
                              className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                              style={{
                                backgroundColor: 'var(--accent-soft)',
                                color: 'var(--accent-ink)',
                              }}
                            >
                              <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                              Cooldown
                            </span>
                          )}
                        </div>
                        {rec.pathLabels && rec.pathLabels.length > 1 && (
                          <div
                            className="flex flex-wrap items-center gap-1 text-[11px]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {rec.pathLabels.map((crumb, cIdx) => (
                              <span
                                key={`${crumb}-${cIdx}`}
                                className="inline-flex items-center gap-0.5"
                              >
                                {cIdx > 0 && (
                                  <ChevronRight
                                    className="h-2.5 w-2.5 opacity-60"
                                    aria-hidden="true"
                                  />
                                )}
                                <span>{crumb}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <span
                        className="shrink-0 text-[11px] tabular-nums pt-0.5"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {formatRelativeTime(rec.timestamp)}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => clearWheelSpinHistory(wheelId)}
                  className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear History
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </DraggableSheet>
  );
}
