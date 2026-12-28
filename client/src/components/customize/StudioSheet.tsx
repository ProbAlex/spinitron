import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  CloudOff,
  Copy,
  Download,
  FolderInput,
  GitBranch,
  KeyRound,
  Link2,
  LogOut,
  RefreshCw,
  Share,
  Smartphone,
  Sparkles,
  Trash2,
  User,
  Vibrate,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DraggableSheet } from '../ui/DraggableSheet';
import { useSpinitronStore } from '../../store/useSpinitronStore';
import {
  CARD_SKINS,
  DICE_SKINS,
  SLICE_PALETTES,
  THEME_LIST,
  THEMES,
  WHEEL_SKINS,
} from '../../core/themes';
import {
  createDefaultDiceConfig,
  createDefaultDrawConfig,
} from '../../core/starterData';
import {
  changeAccountPassword,
  deleteAccount,
  deleteShareLink,
  listMyShares,
  type UserShareSummary,
} from '../../core/api';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
  icon,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  description?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="flex items-start gap-2.5 min-w-0">
        {icon && (
          <span className="mt-0.5 shrink-0" style={{ color: 'var(--metal-mid)' }}>
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
            {label}
          </div>
          {description && (
            <div className="text-xs leading-snug mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {description}
            </div>
          )}
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={onChange}
        className="pressable relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 cursor-pointer"
        style={{
          backgroundColor: checked ? 'var(--accent)' : 'var(--bg-base)',
          borderColor: checked ? 'var(--accent)' : 'var(--border-strong)',
        }}
      >
        <span
          className="inline-block h-4 w-4 rounded-full transition-transform duration-150"
          style={{
            backgroundColor: checked ? 'var(--text-on-accent)' : 'var(--text-secondary)',
            transform: checked ? 'translateX(20px)' : 'translateX(0px)',
          }}
        />
      </button>
    </div>
  );
}

export function StudioSheet() {
  const isOpen = useSpinitronStore((s) => s.isStudioOpen);
  if (!isOpen) return null;
  return <StudioSheetInner />;
}

function StudioSheetInner() {
  const setStudioOpen = useSpinitronStore((s) => s.setStudioOpen);
  const setImportExportOpen = useSpinitronStore((s) => s.setImportExportOpen);
  const workspace = useSpinitronStore((s) => s.workspace);
  const user = useSpinitronStore((s) => s.user);
  const syncStatus = useSpinitronStore((s) => s.syncStatus);
  const syncError = useSpinitronStore((s) => s.syncError);
  const setTheme = useSpinitronStore((s) => s.setTheme);
  const setDefaultWheelSkin = useSpinitronStore((s) => s.setDefaultWheelSkin);
  const setDefaultPalette = useSpinitronStore((s) => s.setDefaultPalette);
  const updateWheel = useSpinitronStore((s) => s.updateWheel);
  const updateDiceConfig = useSpinitronStore((s) => s.updateDiceConfig);
  const updateDrawConfig = useSpinitronStore((s) => s.updateDrawConfig);
  const updatePreferences = useSpinitronStore((s) => s.updatePreferences);
  const signUp = useSpinitronStore((s) => s.signUp);
  const signIn = useSpinitronStore((s) => s.signIn);
  const signOut = useSpinitronStore((s) => s.signOut);
  const clearAuthState = useSpinitronStore((s) => s.clearAuthState);
  const syncNow = useSpinitronStore((s) => s.syncNow);
  const pushToast = useSpinitronStore((s) => s.pushToast);

  const activeWheel = workspace.wheels[workspace.activeWheelId];
  const currentTheme = THEMES[workspace.preferences.theme] ?? THEMES['fire-red'];
  const activeDiceSkin = (workspace.dice ?? createDefaultDiceConfig()).skin;
  const activeCardSkin = (workspace.draw ?? createDefaultDrawConfig()).skin;

  // Account auth form state
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Change password & delete account panels
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePw, setDeletePw] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);

  // My Shared Links management (for 100-share quota)
  const [shares, setShares] = useState<UserShareSummary[]>([]);
  const [sharesLoading, setSharesLoading] = useState(false);
  const [sharesError, setSharesError] = useState<string | null>(null);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const copyShareTimerRef = useRef<number | null>(null);

  // Skin scope binary switch: Global vs Active Wheel
  const [skinScope, setSkinScope] = useState<'global' | 'wheel'>('global');

  // PWA install prompt
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    return () => {
      if (copyShareTimerRef.current !== null) {
        window.clearTimeout(copyShareTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setShares([]);
      setSharesError(null);
      return;
    }
    let active = true;
    setSharesLoading(true);
    setSharesError(null);
    listMyShares()
      .then((res) => {
        if (active) setShares(res.shares);
      })
      .catch((err) => {
        if (active) {
          setSharesError(err instanceof Error ? err.message : 'Could not load shared links.');
        }
      })
      .finally(() => {
        if (active) setSharesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const handleCopyShareLink = async (slug: string) => {
    const fullUrl = `${window.location.origin}/s/${slug}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedSlug(slug);
      pushToast('Share link copied to clipboard', { variant: 'success' });
      if (copyShareTimerRef.current !== null) {
        window.clearTimeout(copyShareTimerRef.current);
      }
      copyShareTimerRef.current = window.setTimeout(() => {
        copyShareTimerRef.current = null;
        setCopiedSlug(null);
      }, 2000);
    } catch {
      pushToast(`Share link: ${fullUrl}`, { variant: 'default' });
    }
  };

  const handleDeleteShare = async (share: UserShareSummary) => {
    if (deletingSlug) return;
    setDeletingSlug(share.slug);
    try {
      await deleteShareLink(share.slug);
      setShares((prev) => prev.filter((item) => item.slug !== share.slug));
      pushToast(`Deleted share link for "${share.title}"`, { variant: 'default' });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not delete share link', {
        variant: 'danger',
      });
    } finally {
      setDeletingSlug(null);
    }
  };

  useEffect(() => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((window.navigator as { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setAuthError('Enter both a username and password.');
      return;
    }
    setAuthBusy(true);
    try {
      if (authMode === 'signup') {
        await signUp(cleanUser, password, displayName.trim() || undefined);
      } else {
        await signIn(cleanUser, password, true);
      }
      setUsername('');
      setPassword('');
      setDisplayName('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPw || !newPw) return;
    setPwBusy(true);
    try {
      await changeAccountPassword({ currentPassword: currentPw, newPassword: newPw });
      pushToast('Password updated', { variant: 'success' });
      setCurrentPw('');
      setNewPw('');
      setPwOpen(false);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not update password', {
        variant: 'danger',
      });
    } finally {
      setPwBusy(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletePw) return;
    setDeleteBusy(true);
    try {
      await deleteAccount(deletePw);
      clearAuthState();
      setDeletePw('');
      setDeleteOpen(false);
      pushToast('Account deleted — local wheels remain on this device', { variant: 'default' });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not delete account', {
        variant: 'danger',
      });
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
      pushToast('Spinitron installed to your Home Screen', { variant: 'success' });
    }
  };

  const activeSkinValue =
    skinScope === 'wheel' && activeWheel
      ? activeWheel.skin ?? workspace.preferences.defaultWheelSkin
      : workspace.preferences.defaultWheelSkin;

  const activePaletteValue =
    activeWheel?.paletteId ?? workspace.preferences.defaultPalette;

  const syncPillLabel =
    syncStatus === 'synced'
      ? 'Synced'
      : syncStatus === 'syncing'
        ? 'Syncing...'
        : syncStatus === 'offline'
          ? 'Offline'
          : syncStatus === 'error'
            ? 'Sync Issue'
            : 'Local Only';

  const syncPillColor =
    syncStatus === 'synced'
      ? 'var(--status-success)'
      : syncStatus === 'syncing'
        ? 'var(--metal-mid)'
        : syncStatus === 'offline' || syncStatus === 'error'
          ? 'var(--status-warning)'
          : 'var(--text-muted)';

  return (
    <DraggableSheet
      open
      onClose={() => setStudioOpen(false)}
      title="Studio"
      subtitle="Themes, wheel finishes, audio, and cloud sync"
      maxWidthClass="lg:max-w-[490px]"
    >
      <div className="space-y-6">
        {/* 1. Account & Cloud Sync */}
        <section className="space-y-2.5">
          <h3
            className="font-display text-base font-semibold tracking-[-0.015em]"
            style={{ color: 'var(--text-primary)' }}
          >
            Account &amp; Cloud Sync
          </h3>

          <div
            className="rounded-2xl border p-4 space-y-3.5"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {user ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-full border shrink-0"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--accent-ink)',
                      }}
                    >
                      <User className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div
                        className="text-sm font-semibold truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {user.displayName || user.username}
                      </div>
                      <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                        @{user.username}
                      </div>
                    </div>
                  </div>

                  <span
                    className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium shrink-0"
                    style={{
                      backgroundColor: 'var(--bg-base)',
                      borderColor: 'var(--border-subtle)',
                      color: syncPillColor,
                    }}
                  >
                    {syncStatus === 'offline' ? (
                      <CloudOff className="h-3.5 w-3.5" />
                    ) : (
                      <Cloud className="h-3.5 w-3.5" />
                    )}
                    {syncPillLabel}
                  </span>
                </div>

                {syncError && (
                  <p role="alert" className="text-xs" style={{ color: 'var(--status-warning)' }}>
                    {syncError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void syncNow()}
                    disabled={syncStatus === 'syncing'}
                    className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                    />
                    Sync Now
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDeleteOpen(false);
                      setPwOpen((o) => !o);
                    }}
                    className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Password
                  </button>

                  <button
                    type="button"
                    onClick={() => void signOut(false)}
                    className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => void signOut(true)}
                    className="underline underline-offset-2 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Sign out all devices
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPwOpen(false);
                      setDeleteOpen((o) => !o);
                    }}
                    className="inline-flex items-center gap-1 underline underline-offset-2 cursor-pointer"
                    style={{ color: 'var(--status-danger)' }}
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete account
                  </button>
                </div>

                {pwOpen && (
                  <form
                    onSubmit={handleChangePassword}
                    className="space-y-2.5 pt-3"
                    style={{ borderTop: '1px solid var(--border-subtle)' }}
                  >
                    <input
                      type="password"
                      value={currentPw}
                      onChange={(e) => setCurrentPw(e.target.value)}
                      placeholder="Current password"
                      aria-label="Current password"
                      autoComplete="current-password"
                      className="w-full rounded-xl border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-base)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <input
                      type="password"
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      placeholder="New password (min 8 characters)"
                      aria-label="New password"
                      autoComplete="new-password"
                      className="w-full rounded-xl border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-base)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <button
                      type="submit"
                      disabled={pwBusy || !currentPw || newPw.length < 8}
                      className="pressable accent-hover rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--text-on-accent)',
                      }}
                    >
                      {pwBusy ? 'Updating...' : 'Update Password'}
                    </button>
                  </form>
                )}

                {deleteOpen && (
                  <form
                    onSubmit={handleDeleteAccount}
                    className="space-y-2.5 pt-3"
                    style={{ borderTop: '1px solid var(--border-subtle)' }}
                  >
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--status-danger)' }}>
                      Confirm your password to permanently delete your cloud account and synced
                      backups. Local wheels on this device are kept.
                    </p>
                    <input
                      type="password"
                      value={deletePw}
                      onChange={(e) => setDeletePw(e.target.value)}
                      placeholder="Enter password to confirm"
                      aria-label="Confirm password to delete account"
                      autoComplete="current-password"
                      className="w-full rounded-xl border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-base)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <button
                      type="submit"
                      disabled={deleteBusy || !deletePw}
                      className="pressable rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
                      style={{
                        backgroundColor: 'var(--danger-bg)',
                        color: 'var(--danger-ink)',
                      }}
                    >
                      {deleteBusy ? 'Deleting...' : 'Delete My Account'}
                    </button>
                  </form>
                )}

                {/* Compact My Shared Links management */}
                <div
                  className="space-y-2 pt-3"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 text-xs font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <Link2 className="h-3.5 w-3.5" style={{ color: 'var(--metal-mid)' }} />
                      <span>My Shared Links</span>
                    </span>
                    <span
                      className="font-mono-num text-[11px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {shares.length}/100
                    </span>
                  </div>

                  {sharesError && (
                    <p role="alert" className="text-xs" style={{ color: 'var(--status-warning)' }}>
                      {sharesError}
                    </p>
                  )}

                  {sharesLoading ? (
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Loading shared links...
                    </p>
                  ) : shares.length === 0 ? (
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      No active public share links yet.
                    </p>
                  ) : (
                    <ul className="max-h-44 overflow-y-auto space-y-1.5">
                      {shares.map((share) => {
                        const isCopied = copiedSlug === share.slug;
                        const isDeleting = deletingSlug === share.slug;
                        return (
                          <li
                            key={share.slug}
                            className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
                            style={{
                              backgroundColor: 'var(--bg-base)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            <div className="min-w-0 flex-1">
                              <div
                                className="text-xs font-medium truncate"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                {share.title}
                              </div>
                              <div
                                className="text-[11px] font-mono-num"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                /s/{share.slug} · {share.views}{' '}
                                {share.views === 1 ? 'view' : 'views'}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleCopyShareLink(share.slug)}
                                aria-label={`Copy share link for ${share.title}`}
                                title="Copy link"
                                className="pressable surface-hover inline-flex h-8 w-8 items-center justify-center rounded-lg border cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-subtle)',
                                  color: isCopied
                                    ? 'var(--status-success)'
                                    : 'var(--text-secondary)',
                                }}
                              >
                                {isCopied ? (
                                  <Check className="h-3.5 w-3.5" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>

                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => void handleDeleteShare(share)}
                                aria-label={`Delete share link for ${share.title}`}
                                title="Delete share link"
                                className="pressable surface-hover inline-flex h-8 w-8 items-center justify-center rounded-lg border cursor-pointer disabled:opacity-45"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--status-danger)',
                                }}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Guest Mode (Saved on this device)
                  </span>
                  <div
                    role="group"
                    aria-label="Account action"
                    className="inline-flex rounded-full border p-0.5"
                    style={{
                      backgroundColor: 'var(--bg-base)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <button
                      type="button"
                      aria-pressed={authMode === 'signin'}
                      onClick={() => {
                        setAuthMode('signin');
                        setAuthError(null);
                      }}
                      className="rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                      style={{
                        backgroundColor:
                          authMode === 'signin' ? 'var(--bg-surface-elevated)' : 'transparent',
                        color:
                          authMode === 'signin' ? 'var(--text-primary)' : 'var(--text-muted)',
                      }}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      aria-pressed={authMode === 'signup'}
                      onClick={() => {
                        setAuthMode('signup');
                        setAuthError(null);
                      }}
                      className="rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                      style={{
                        backgroundColor:
                          authMode === 'signup' ? 'var(--bg-surface-elevated)' : 'transparent',
                        color:
                          authMode === 'signup' ? 'var(--text-primary)' : 'var(--text-muted)',
                      }}
                    >
                      Create Account
                    </button>
                  </div>
                </div>

                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  Sync wheels across phone, iPad, and desktop, and create public share links. Your
                  existing local wheels migrate automatically.
                </p>

                <form onSubmit={handleAuthSubmit} className="space-y-2.5">
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Username"
                    aria-label="Username"
                    autoComplete="username"
                    className="w-full rounded-xl border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-base)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  {authMode === 'signup' && (
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Display name (optional)"
                      aria-label="Display name (optional)"
                      autoComplete="name"
                      className="w-full rounded-xl border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-base)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  )}
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      authMode === 'signup' ? 'Password (min 8 characters)' : 'Password'
                    }
                    aria-label={authMode === 'signup' ? 'New password' : 'Password'}
                    autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                    className="w-full rounded-xl border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-base)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />

                  {authError && (
                    <p role="alert" className="text-xs" style={{ color: 'var(--status-danger)' }}>
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="pressable accent-hover w-full rounded-full py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--text-on-accent)',
                    }}
                  >
                    {authBusy
                      ? 'Please wait...'
                      : authMode === 'signup'
                        ? 'Create Account & Sync Wheels'
                        : 'Sign In & Sync'}
                  </button>
                </form>
              </>
            )}
          </div>
        </section>

        {/* 2. Color Theme (10 themes) */}
        <section className="space-y-2.5">
          <h3
            className="font-display text-base font-semibold tracking-[-0.015em]"
            style={{ color: 'var(--text-primary)' }}
          >
            Color Theme
          </h3>

          <div className="grid grid-cols-2 gap-2">
            {THEME_LIST.map((t) => {
              const selected = workspace.preferences.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  aria-pressed={selected}
                  className="pressable surface-hover flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left cursor-pointer"
                  style={{
                    backgroundColor: selected
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface-elevated)',
                    borderColor: selected ? 'var(--border-strong)' : 'var(--border-subtle)',
                  }}
                >
                  <span
                    className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border overflow-hidden"
                    style={{
                      backgroundColor: t.cssVars.bgBase,
                      borderColor: t.swatchSecondary,
                    }}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full"
                      style={{ backgroundColor: t.swatch }}
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className="block text-xs font-semibold truncate"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {t.name}
                    </span>
                    <span
                      className="block text-[11px] truncate"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {t.subtitle}
                    </span>
                  </span>
                  {selected && (
                    <Check
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--accent-ink)' }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. Wheel Skin (6 bespoke finishes) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3
              className="font-display text-base font-semibold tracking-[-0.015em]"
              style={{ color: 'var(--text-primary)' }}
            >
              Wheel Skin
            </h3>
            {activeWheel && (
              <div
                role="group"
                aria-label="Wheel skin scope"
                className="inline-flex rounded-full border p-0.5"
                style={{
                  backgroundColor: 'var(--bg-base)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <button
                  type="button"
                  aria-pressed={skinScope === 'global'}
                  onClick={() => setSkinScope('global')}
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      skinScope === 'global' ? 'var(--bg-surface-elevated)' : 'transparent',
                    color:
                      skinScope === 'global' ? 'var(--text-primary)' : 'var(--text-muted)',
                  }}
                >
                  All Wheels
                </button>
                <button
                  type="button"
                  aria-pressed={skinScope === 'wheel'}
                  onClick={() => setSkinScope('wheel')}
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      skinScope === 'wheel' ? 'var(--bg-surface-elevated)' : 'transparent',
                    color:
                      skinScope === 'wheel' ? 'var(--text-primary)' : 'var(--text-muted)',
                  }}
                >
                  This Wheel
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {WHEEL_SKINS.map((skin) => {
              const selected = activeSkinValue === skin.id;
              return (
                <button
                  key={skin.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    if (skinScope === 'wheel' && activeWheel) {
                      updateWheel(activeWheel.id, { skin: skin.id });
                    } else {
                      setDefaultWheelSkin(skin.id);
                      if (activeWheel?.skin) {
                        updateWheel(activeWheel.id, { skin: undefined });
                      }
                    }
                  }}
                  className="pressable surface-hover flex flex-col justify-between gap-1 rounded-2xl border p-3 text-left cursor-pointer"
                  style={{
                    backgroundColor: selected
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface-elevated)',
                    borderColor: selected ? 'var(--border-strong)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-xs font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {skin.name}
                    </span>
                    {selected && (
                      <Check
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--accent-ink)' }}
                      />
                    )}
                  </div>
                  <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                    {skin.tagline}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3b. Dice Material Skin (5 tabletop finishes) */}
        <section className="space-y-2.5">
          <h3
            className="font-display text-base font-semibold tracking-[-0.015em]"
            style={{ color: 'var(--text-primary)' }}
          >
            Dice Material
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {DICE_SKINS.map((skin) => {
              const selected = activeDiceSkin === skin.id;
              return (
                <button
                  key={skin.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => updateDiceConfig({ skin: skin.id })}
                  className="pressable surface-hover flex items-start gap-2.5 rounded-2xl border p-3 text-left cursor-pointer"
                  style={{
                    backgroundColor: selected
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface-elevated)',
                    borderColor: selected ? 'var(--border-strong)' : 'var(--border-subtle)',
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border"
                    style={{
                      backgroundColor: skin.swatch,
                      borderColor: skin.swatchEdge,
                    }}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: skin.swatchEdge }}
                    />
                  </span>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="flex items-center justify-between gap-1.5">
                      <span
                        className="text-xs font-semibold truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {skin.name}
                      </span>
                      {selected && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: 'var(--accent-ink)' }}
                        />
                      )}
                    </span>
                    <span
                      className="block text-[11px] leading-snug"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {skin.tagline}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3c. Card Deck Skin (5 bespoke deck finishes) */}
        <section className="space-y-2.5">
          <h3
            className="font-display text-base font-semibold tracking-[-0.015em]"
            style={{ color: 'var(--text-primary)' }}
          >
            Card Deck Finish
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {CARD_SKINS.map((skin) => {
              const selected = activeCardSkin === skin.id;
              return (
                <button
                  key={skin.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => updateDrawConfig({ skin: skin.id })}
                  className="pressable surface-hover flex items-start gap-2.5 rounded-2xl border p-3 text-left cursor-pointer"
                  style={{
                    backgroundColor: selected
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface-elevated)',
                    borderColor: selected ? 'var(--border-strong)' : 'var(--border-subtle)',
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex h-7 w-5 shrink-0 items-center justify-center rounded border"
                    style={{
                      backgroundColor: skin.swatchBack,
                      borderColor: skin.swatchTrim,
                    }}
                  >
                    <span
                      className="h-2.5 w-2.5 rotate-45 border"
                      style={{ borderColor: skin.swatchTrim }}
                    />
                  </span>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="flex items-center justify-between gap-1.5">
                      <span
                        className="text-xs font-semibold truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {skin.name}
                      </span>
                      {selected && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: 'var(--accent-ink)' }}
                        />
                      )}
                    </span>
                    <span
                      className="block text-[11px] leading-snug"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {skin.tagline}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 4. Slice Color Palette & Active Wheel Accent Override */}
        <section className="space-y-2.5">
          <h3
            className="font-display text-base font-semibold tracking-[-0.015em]"
            style={{ color: 'var(--text-primary)' }}
          >
            Slice Color Palette
          </h3>

          <div className="grid grid-cols-2 gap-2">
            {SLICE_PALETTES.map((pal) => {
              const colors = currentTheme.palettes[pal.id] ?? [];
              const selected = activePaletteValue === pal.id;
              return (
                <button
                  key={pal.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setDefaultPalette(pal.id);
                    if (activeWheel) {
                      updateWheel(activeWheel.id, { paletteId: pal.id });
                    }
                  }}
                  className="pressable surface-hover rounded-2xl border p-3 text-left space-y-2 cursor-pointer"
                  style={{
                    backgroundColor: selected
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface-elevated)',
                    borderColor: selected ? 'var(--border-strong)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className="text-xs font-semibold truncate"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {pal.name}
                    </span>
                    {selected && (
                      <Check
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--accent-ink)' }}
                      />
                    )}
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full">
                    {colors.slice(0, 6).map((hex, i) => (
                      <span
                        key={`${pal.id}-${i}`}
                        className="flex-1"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>

          {activeWheel && (
            <div
              className="flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Active wheel rim accent
                </div>
                <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                  Optional tint for {activeWheel.title}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {activeWheel.customAccent && (
                  <button
                    type="button"
                    onClick={() => updateWheel(activeWheel.id, { customAccent: undefined })}
                    className="text-[11px] underline underline-offset-2 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Reset
                  </button>
                )}
                <input
                  type="color"
                  aria-label="Active wheel custom rim accent"
                  value={activeWheel.customAccent ?? currentTheme.cssVars.accent}
                  onChange={(e) =>
                    updateWheel(activeWheel.id, { customAccent: e.target.value })
                  }
                  className="h-7 w-9 cursor-pointer rounded-lg border bg-transparent p-0.5"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
              </div>
            </div>
          )}
        </section>

        {/* 5. Feel & Audio */}
        <section className="space-y-2.5">
          <h3
            className="font-display text-base font-semibold tracking-[-0.015em]"
            style={{ color: 'var(--text-primary)' }}
          >
            Feel &amp; Audio
          </h3>

          <div
            className="divide-y rounded-2xl border px-4"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="py-1" style={{ borderColor: 'var(--border-subtle)' }}>
              <ToggleSwitch
                checked={workspace.preferences.soundEnabled}
                onChange={() =>
                  updatePreferences({ soundEnabled: !workspace.preferences.soundEnabled })
                }
                label="Sound effects"
                description="Peg clicks, celebratory chime, and coin ping"
                icon={
                  workspace.preferences.soundEnabled ? (
                    <Volume2 className="h-4 w-4" />
                  ) : (
                    <VolumeX className="h-4 w-4" />
                  )
                }
              />
              {workspace.preferences.soundEnabled && (
                <div className="flex items-center gap-3 pb-3 pl-6">
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Volume
                  </span>
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.05}
                    aria-label="Sound volume"
                    value={workspace.preferences.soundVolume}
                    onChange={(e) =>
                      updatePreferences({ soundVolume: Number(e.target.value) })
                    }
                    className="spinitron-range flex-1"
                  />
                  <span
                    className="font-mono-num text-xs w-9 text-right"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {Math.round(workspace.preferences.soundVolume * 100)}%
                  </span>
                </div>
              )}
            </div>

            <div style={{ borderColor: 'var(--border-subtle)' }}>
              <ToggleSwitch
                checked={workspace.preferences.hapticsEnabled}
                onChange={() =>
                  updatePreferences({ hapticsEnabled: !workspace.preferences.hapticsEnabled })
                }
                label="Haptic feedback"
                description="Subtle tap vibrations on mobile devices"
                icon={<Vibrate className="h-4 w-4" />}
              />
            </div>

            <div style={{ borderColor: 'var(--border-subtle)' }}>
              <ToggleSwitch
                checked={workspace.preferences.autoCascadeSubWheels}
                onChange={() =>
                  updatePreferences({
                    autoCascadeSubWheels: !workspace.preferences.autoCascadeSubWheels,
                  })
                }
                label="Auto-cascade sub-wheels"
                description="Automatically spin linked sub-wheels when selected"
                icon={<GitBranch className="h-4 w-4" />}
              />
            </div>

            <div style={{ borderColor: 'var(--border-subtle)' }}>
              <ToggleSwitch
                checked={workspace.preferences.celebrationEffects}
                onChange={() =>
                  updatePreferences({
                    celebrationEffects: !workspace.preferences.celebrationEffects,
                  })
                }
                label="Celebration effects"
                description="Burst confetti when a final winner lands"
                icon={<Sparkles className="h-4 w-4" />}
              />
            </div>
          </div>
        </section>

        {/* 6. Data & App Install */}
        <section className="space-y-2.5">
          <h3
            className="font-display text-base font-semibold tracking-[-0.015em]"
            style={{ color: 'var(--text-primary)' }}
          >
            Data &amp; Home Screen App
          </h3>

          <div
            className="rounded-2xl border p-4 space-y-3.5"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                setStudioOpen(false);
                setImportExportOpen(true);
              }}
              className="pressable surface-hover flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <span className="flex items-center gap-2.5 text-sm font-medium">
                <FolderInput className="h-4 w-4" style={{ color: 'var(--metal-mid)' }} />
                Import &amp; Export Wheels
              </span>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Wheel of Names, JSON, CSV
              </span>
            </button>

            <div
              className="pt-3 space-y-2"
              style={{ borderTop: '1px solid var(--border-subtle)' }}
            >
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                <Smartphone className="h-4 w-4" style={{ color: 'var(--metal-mid)' }} />
                <span>Add Spinitron to Home Screen</span>
              </div>

              {isStandalone ? (
                <p className="text-xs" style={{ color: 'var(--status-success)' }}>
                  Running in full-screen Home Screen app mode.
                </p>
              ) : installPrompt ? (
                <button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  className="pressable accent-hover inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--text-on-accent)',
                  }}
                >
                  <Download className="h-3.5 w-3.5" />
                  Install App
                </button>
              ) : (
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  On iPhone or iPad Safari, tap{' '}
                  <span
                    className="inline-flex items-center gap-0.5 font-semibold"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <Share className="h-3 w-3 inline" /> Share
                  </span>{' '}
                  then choose <strong style={{ color: 'var(--text-secondary)' }}>Add to Home Screen</strong>.
                  On Chrome or Android, open the browser menu and select{' '}
                  <strong style={{ color: 'var(--text-secondary)' }}>Install App</strong>.
                </p>
              )}
            </div>
          </div>
        </section>
      </div>
    </DraggableSheet>
  );
}
