import type { ReactNode } from 'react';
import {
  Dices,
  Disc3,
  FolderInput,
  Library,
  SlidersHorizontal,
  Spade,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useSpinitronStore } from '../../store/useSpinitronStore';
import type { NavDestination } from '../../core/types';
import { LogoMark } from '../ui/LogoMark';

export interface AppShellProps {
  children: ReactNode;
}

function CoinMedallionIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5.5" strokeDasharray="2 2.2" />
      <path d="M12 8.7L13.1 10.9L15.3 12L13.1 13.1L12 15.3L10.9 13.1L8.7 12L10.9 10.9Z" />
    </svg>
  );
}

const NAV_ITEMS: Array<{
  id: NavDestination;
  label: string;
}> = [
  { id: 'spin', label: 'Spin' },
  { id: 'coin', label: 'Coin' },
  { id: 'dice', label: 'Dice' },
  { id: 'draw', label: 'Draw' },
  { id: 'library', label: 'Library' },
];

function NavIcon({ id, className }: { id: NavDestination; className?: string }) {
  if (id === 'spin') return <Disc3 className={className} />;
  if (id === 'coin') return <CoinMedallionIcon className={className} />;
  if (id === 'dice') return <Dices className={className} />;
  if (id === 'draw') return <Spade className={className} />;
  return <Library className={className} />;
}

export function AppShell({ children }: AppShellProps) {
  const nav = useSpinitronStore((s) => s.nav);
  const setNav = useSpinitronStore((s) => s.setNav);
  const setStudioOpen = useSpinitronStore((s) => s.setStudioOpen);
  const setImportExportOpen = useSpinitronStore((s) => s.setImportExportOpen);
  const soundEnabled = useSpinitronStore((s) => s.workspace.preferences.soundEnabled);
  const updatePreferences = useSpinitronStore((s) => s.updatePreferences);
  const user = useSpinitronStore((s) => s.user);
  const syncStatus = useSpinitronStore((s) => s.syncStatus);

  const syncDotColor =
    !user
      ? 'var(--text-muted)'
      : syncStatus === 'synced'
        ? 'var(--status-success)'
        : syncStatus === 'syncing'
          ? 'var(--metal-mid)'
          : 'var(--status-warning)';

  const syncTitle = !user
    ? 'Local guest mode'
    : syncStatus === 'synced'
      ? `Synced as @${user.username}`
      : syncStatus === 'syncing'
        ? 'Syncing to cloud...'
        : 'Offline or sync retry pending';

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row">
      {/* Skip to main content link for keyboard & screen-reader users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-full focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:shadow-lg"
        style={{
          backgroundColor: 'var(--accent)',
          color: 'var(--text-on-accent)',
        }}
      >
        Skip to main content
      </a>

      {/* Desktop / iPad Landscape slim vertical left rail (>=1024px) */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex lg:flex-col lg:w-[84px] lg:shrink-0 lg:sticky lg:top-0 lg:h-[100dvh] items-center justify-between py-5 pl-safe z-30"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 88%, transparent)',
          borderRight: '1px solid var(--border-subtle)',
        }}
      >
        <div className="flex flex-col items-center gap-6">
          <button
            type="button"
            onClick={() => setNav('spin')}
            aria-label="Spinitron home"
            className="pressable rounded-2xl p-1 cursor-pointer"
          >
            <LogoMark size={36} />
          </button>

          <nav className="flex flex-col items-center gap-2">
            {NAV_ITEMS.map((item) => {
              const active = nav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setNav(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className="pressable surface-hover flex w-16 flex-col items-center justify-center gap-1 rounded-2xl py-2.5 px-1 cursor-pointer border"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    borderColor: active ? 'var(--border-strong)' : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                  }}
                >
                  <NavIcon id={item.id} className="h-5 w-5" />
                  <span className="text-[11px] font-semibold tracking-tight">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom rail controls: Import/Export & Studio */}
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => setImportExportOpen(true)}
            aria-label="Import and export"
            title="Import & Export"
            className="pressable surface-hover inline-flex h-11 w-11 items-center justify-center rounded-2xl border cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <FolderInput className="h-4.5 w-4.5" />
          </button>

          <button
            type="button"
            onClick={() => setStudioOpen(true)}
            aria-label="Open Studio settings"
            title="Studio — Themes, Skins & Account"
            className="pressable surface-hover relative inline-flex h-11 w-11 items-center justify-center rounded-2xl border cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <SlidersHorizontal className="h-4.5 w-4.5" />
            <span
              title={syncTitle}
              className="absolute right-2 top-2 h-2 w-2 rounded-full"
              style={{ backgroundColor: syncDotColor }}
            />
          </button>
        </div>
      </aside>

      {/* Content column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-[100dvh]">
        {/* Mobile & Desktop compact translucent top header */}
        <header
          className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 lg:px-6 py-2.5 pt-[calc(0.625rem+var(--safe-top))] backdrop-blur-md"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-base) 78%, transparent)',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          {/* Left: Wordmark (mobile shows icon + wordmark; desktop shows clean wordmark) */}
          <button
            type="button"
            onClick={() => setNav('spin')}
            className="pressable inline-flex items-center gap-2 cursor-pointer"
          >
            <span className="lg:hidden">
              <LogoMark size={28} showWordmark />
            </span>
            <span
              className="hidden lg:inline font-display text-[1.18rem] font-semibold tracking-[-0.025em]"
              style={{ color: 'var(--text-primary)' }}
            >
              Spinitron
            </span>
          </button>

          {/* Right: Sync indicator, Sound toggle, Import/Export (mobile), Studio button */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setStudioOpen(true)}
              aria-label={`Account and sync status: ${syncTitle}`}
              title={syncTitle}
              className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: syncDotColor }}
              />
              <span className="hidden sm:inline truncate max-w-[110px]">
                {user ? `@${user.username}` : 'Local'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => updatePreferences({ soundEnabled: !soundEnabled })}
              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              aria-pressed={soundEnabled}
              title={soundEnabled ? 'Sound on' : 'Sound muted'}
              className="pressable surface-hover inline-flex h-9 w-9 items-center justify-center rounded-full border cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: soundEnabled ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setImportExportOpen(true)}
              aria-label="Import and export"
              title="Import & Export"
              className="lg:hidden pressable surface-hover inline-flex h-9 w-9 items-center justify-center rounded-full border cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <FolderInput className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setStudioOpen(true)}
              className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" style={{ color: 'var(--metal-mid)' }} />
              <span>Studio</span>
            </button>
          </div>
        </header>

        {/* Active destination main surface */}
        <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col min-w-0 outline-none">
          {children}
        </main>

        {/* Mobile / iPad Portrait frosted bottom navigation bar (<1024px) */}
        <nav
          aria-label="Main navigation"
          className="lg:hidden fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 px-2 pt-2 pb-[calc(0.5rem+var(--safe-bottom))] backdrop-blur-lg"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-surface) 88%, transparent)',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          {NAV_ITEMS.map((item) => {
            const active = nav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className="pressable flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 cursor-pointer"
                style={{
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                }}
              >
                <NavIcon id={item.id} className="h-5 w-5" />
                <span className="text-[11px] font-semibold leading-none">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
