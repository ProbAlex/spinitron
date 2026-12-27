import { useMemo } from 'react';
import { ChevronRight, GitBranch, Scale } from 'lucide-react';
import { DraggableSheet } from '../ui/DraggableSheet';
import { computeLeafOdds, formatPercentage } from '../../core/probability';
import type { Wheel } from '../../core/types';

export interface LeafOddsDrawerProps {
  open: boolean;
  onClose: () => void;
  wheelId: string;
  wheels: Record<string, Wheel>;
}

export function LeafOddsDrawer({
  open,
  onClose,
  wheelId,
  wheels,
}: LeafOddsDrawerProps) {
  const rootWheel = wheels[wheelId];

  const entries = useMemo(() => {
    if (!open || !rootWheel) return [];
    return computeLeafOdds(wheelId, wheels);
  }, [open, wheelId, wheels, rootWheel]);

  const maxProb = useMemo(() => {
    return entries.reduce((max, e) => (e.probability > max ? e.probability : max), 0);
  }, [entries]);

  const isUniform = useMemo(() => {
    if (entries.length <= 1) return true;
    const first = entries[0]?.probability ?? 0;
    return entries.every((e) => Math.abs(e.probability - first) < 1e-6);
  }, [entries]);

  const hasSubWheels = useMemo(
    () => entries.some((e) => e.wheelIds.length > 1),
    [entries],
  );

  return (
    <DraggableSheet
      open={open}
      onClose={onClose}
      title="Outcome Odds"
      subtitle={
        rootWheel
          ? `${rootWheel.title} · ${entries.length} reachable ${
              entries.length === 1 ? 'outcome' : 'outcomes'
            }`
          : undefined
      }
      maxWidthClass="lg:max-w-[480px]"
    >
      {!rootWheel || entries.length === 0 ? (
        <div
          className="rounded-2xl border p-6 text-center text-sm"
          style={{
            backgroundColor: 'var(--bg-surface-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          No active outcomes are reachable on this wheel. Enable at least one option or populate
          linked sub-wheels to see probabilities.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Summary note */}
          <div
            className="flex items-start gap-3 rounded-2xl border px-4 py-3 text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <Scale
              className="h-4 w-4 shrink-0 mt-0.5"
              style={{ color: 'var(--metal-mid)' }}
            />
            <div>
              {rootWheel.autoNormalize && isUniform ? (
                <span>
                  Auto-normalization is active: every final outcome across{' '}
                  {hasSubWheels ? 'all nested sub-wheels ' : 'this wheel '}
                  carries an identical{' '}
                  <strong
                    className="font-mono-num"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {formatPercentage(100 / entries.length)}
                  </strong>{' '}
                  chance.
                </span>
              ) : (
                <span>
                  Showing compound end-to-end odds across all active slices
                  {hasSubWheels ? ' and linked sub-wheels' : ''}. Probabilities sum to{' '}
                  <strong
                    className="font-mono-num"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    100%
                  </strong>
                  .
                </span>
              )}
            </div>
          </div>

          {/* Outcome list */}
          <div
            className="divide-y rounded-2xl border overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {entries.map((entry) => {
              const barPct = maxProb > 0 ? (entry.probability / maxProb) * 100 : 0;
              const breadcrumb = entry.path.slice(0, -1);

              return (
                <div
                  key={entry.key}
                  className="px-4 py-3"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div
                        className="text-sm font-medium truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {entry.label}
                      </div>
                      {breadcrumb.length > 1 && (
                        <div
                          className="mt-0.5 flex flex-wrap items-center gap-0.5 text-[11px]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <GitBranch className="h-3 w-3 mr-0.5 shrink-0" />
                          {breadcrumb.map((seg, i) => (
                            <span
                              key={`${entry.key}-b-${i}`}
                              className="inline-flex items-center gap-0.5"
                            >
                              {i > 0 && <ChevronRight className="h-3 w-3 opacity-70" />}
                              <span>{seg}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <span
                      className="font-mono-num text-sm font-semibold shrink-0"
                      style={{ color: 'var(--accent-ink)' }}
                    >
                      {formatPercentage(entry.percentage)}
                    </span>
                  </div>

                  {/* Proportional odds bar */}
                  <div
                    className="mt-2 h-1.5 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--bg-base)' }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(2, barPct)}%`,
                        backgroundColor: 'var(--accent)',
                        transition: 'width 240ms var(--ease-out)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </DraggableSheet>
  );
}
