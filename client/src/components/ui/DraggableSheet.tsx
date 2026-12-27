import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export interface DraggableSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerAction?: ReactNode;
  children: ReactNode;
  maxWidthClass?: string;
}

const DISMISS_OFFSET_PX = 120;
const DISMISS_VELOCITY = 0.11;

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

// Ref-counted body scroll lock so overlapping sheets never permanently lock scroll
let lockCount = 0;
let savedBodyOverflow = '';

function acquireScrollLock() {
  if (lockCount === 0) {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  lockCount += 1;
}

function releaseScrollLock() {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount === 0) {
    document.body.style.overflow = savedBodyOverflow;
  }
}

// Track open dialog stack so Escape and Tab traps apply only to the topmost sheet
const openSheetStack: symbol[] = [];

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return nodes.filter((el) => {
    if (el.getAttribute('aria-hidden') === 'true') return false;
    if (el.tabIndex < 0) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    return el.getClientRects().length > 0;
  });
}

export function DraggableSheet({
  open,
  onClose,
  title,
  subtitle,
  headerAction,
  children,
  maxWidthClass = 'lg:max-w-[460px]',
}: DraggableSheetProps) {
  const titleId = useId();
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);

  // Direct DOM transform for silky drag performance without parent CSS var recalculation
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const sheetTokenRef = useRef<symbol>(Symbol('DraggableSheet'));
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const draggingRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const startYRef = useRef(0);
  const startTimeRef = useRef(0);
  const currentOffsetRef = useRef(0);

  // Mount & animate enter/exit cleanly without leaking nested rAF
  useEffect(() => {
    if (open) {
      setRendered(true);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setVisible(true);
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        if (raf2) cancelAnimationFrame(raf2);
      };
    } else {
      setVisible(false);
      const timer = window.setTimeout(() => {
        setRendered(false);
      }, 320);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  // Ref-counted body scroll lock, topmost Escape handler, focus trap & focus restoration
  useEffect(() => {
    if (!open) return;

    const token = sheetTokenRef.current;
    openSheetStack.push(token);
    acquireScrollLock();

    const activeEl = document.activeElement;
    if (activeEl instanceof HTMLElement) {
      previouslyFocusedRef.current = activeEl;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (openSheetStack[openSheetStack.length - 1] !== token) return;

      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const panel = panelRef.current;
        if (!panel) return;
        const focusables = getFocusableElements(panel);
        if (focusables.length === 0) {
          e.preventDefault();
          panel.focus();
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const current = document.activeElement;

        if (e.shiftKey) {
          if (current === first || !panel.contains(current)) {
            e.preventDefault();
            last.focus();
          }
        } else if (current === last || !panel.contains(current)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      const idx = openSheetStack.lastIndexOf(token);
      if (idx !== -1) openSheetStack.splice(idx, 1);
      releaseScrollLock();

      const prev = previouslyFocusedRef.current;
      previouslyFocusedRef.current = null;
      if (prev && prev.isConnected) {
        try {
          prev.focus({ preventScroll: true });
        } catch {
          prev.focus();
        }
      }
    };
  }, [open]);

  // Move focus into the dialog once rendered & visible
  useEffect(() => {
    if (!open || !visible) return;
    const panel = panelRef.current;
    if (!panel) return;
    if (panel.contains(document.activeElement)) return;

    const target = closeButtonRef.current ?? panel;
    try {
      target.focus({ preventScroll: true });
    } catch {
      target.focus();
    }
  }, [open, visible]);

  // Reset inline transform when opening
  useEffect(() => {
    if (open && panelRef.current) {
      panelRef.current.style.transform = '';
      panelRef.current.style.transition = '';
    }
  }, [open]);

  const handleDragStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Only drag on mobile/tablet bottom sheet (<1024px)
    if (window.innerWidth >= 1024) return;
    if (draggingRef.current) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    // Never hijack clicks/taps on interactive controls inside the header
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea')) return;

    draggingRef.current = true;
    pointerIdRef.current = e.pointerId;
    startYRef.current = e.clientY;
    startTimeRef.current = performance.now();
    currentOffsetRef.current = 0;

    e.currentTarget.setPointerCapture(e.pointerId);
    if (panelRef.current) {
      panelRef.current.style.transition = 'none';
    }
  };

  const handleDragMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || pointerIdRef.current !== e.pointerId) return;
    const rawDelta = e.clientY - startYRef.current;

    // Damped rubber-band resistance when pulling upward past top
    const offset =
      rawDelta < 0
        ? -Math.min(34, Math.sqrt(Math.abs(rawDelta)) * 2.4)
        : rawDelta;

    currentOffsetRef.current = offset;
    if (panelRef.current) {
      panelRef.current.style.transform = `translate3d(0, ${offset}px, 0)`;
    }
  };

  const finishDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || pointerIdRef.current !== e.pointerId) return;
    draggingRef.current = false;
    pointerIdRef.current = null;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture already released
    }

    const offset = currentOffsetRef.current;
    const elapsed = Math.max(1, performance.now() - startTimeRef.current);
    const velocity = offset > 0 ? offset / elapsed : 0;

    if (panelRef.current) {
      panelRef.current.style.transition = '';
    }

    if (offset >= DISMISS_OFFSET_PX || (offset > 28 && velocity > DISMISS_VELOCITY)) {
      if (panelRef.current) {
        panelRef.current.style.transform = 'translate3d(0, 100%, 0)';
      }
      onClose();
    } else if (panelRef.current) {
      panelRef.current.style.transform = '';
    }
    currentOffsetRef.current = 0;
  };

  if (!rendered) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-stretch lg:justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      {/* Backdrop */}
      <div
        className="sheet-backdrop fixed inset-0 bg-black/60 backdrop-blur-[3px] touch-none"
        style={{ opacity: visible ? 1 : 0 }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Sheet container: Bottom sheet on mobile/tablet, right slide-over on desktop */}
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`relative z-10 flex w-full flex-col overflow-hidden rounded-t-[20px] lg:rounded-t-none lg:rounded-l-[20px] max-h-[90dvh] lg:max-h-none lg:h-full outline-none ${maxWidthClass} sheet-panel-mobile lg:sheet-panel-desktop ${
          visible
            ? 'translate-y-0 lg:translate-x-0 opacity-100'
            : 'translate-y-full lg:translate-y-0 lg:translate-x-full opacity-95'
        }`}
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderTop: '1px solid var(--border-strong)',
          borderLeft: '1px solid var(--border-subtle)',
          boxShadow: '0 -12px 40px rgba(0, 0, 0, 0.45)',
        }}
      >
        {/* Entire sheet header acts as the >=48px mobile drag target */}
        <div
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          className="shrink-0 touch-none lg:touch-auto select-none lg:select-auto cursor-grab active:cursor-grabbing lg:cursor-default"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          {/* Mobile drag handle indicator */}
          <div
            className="flex lg:hidden items-center justify-center pt-3 pb-1.5"
            aria-hidden="true"
          >
            <span
              className="h-1.5 w-11 rounded-full"
              style={{ backgroundColor: 'var(--border-strong)' }}
            />
          </div>

          {/* Header content */}
          <div className="flex items-center justify-between gap-3 px-5 py-3.5 lg:pt-5 min-h-[48px]">
            <div className="min-w-0">
              <h2
                id={titleId}
                className="font-display text-[1.2rem] font-semibold tracking-[-0.02em] truncate"
                style={{ color: 'var(--text-primary)' }}
              >
                {title}
              </h2>
              {subtitle && (
                <p
                  className="text-xs mt-0.5 truncate"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {subtitle}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {headerAction}
              <button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                aria-label={`Close ${title}`}
                className="pressable surface-hover inline-flex h-9 w-9 items-center justify-center rounded-full border cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 pb-[calc(1.25rem+var(--safe-bottom))]">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
