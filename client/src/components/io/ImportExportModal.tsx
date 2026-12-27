import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ClipboardCopy,
  Download,
  FileJson,
  Globe,
  KeyRound,
  Link2,
  Upload,
} from 'lucide-react';
import { DraggableSheet } from '../ui/DraggableSheet';
import { useSpinitronStore } from '../../store/useSpinitronStore';
import {
  buildBackupJson,
  buildSingleWheelBackupJson,
  inspectWheelOfNamesUrl,
  parseImportedContent,
  triggerFileDownload,
} from '../../core/importExport';
import {
  importWheelOfNamesProfile,
  importWheelOfNamesShareUrl,
} from '../../core/api';
import type { Wheel } from '../../core/types';

const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export function ImportExportModal() {
  const isOpen = useSpinitronStore((s) => s.isImportExportOpen);
  if (!isOpen) return null;
  return <ImportExportInner />;
}

function ImportExportInner() {
  const setOpen = useSpinitronStore((s) => s.setImportExportOpen);
  const workspace = useSpinitronStore((s) => s.workspace);
  const importWheels = useSpinitronStore((s) => s.importWheels);
  const restoreBackup = useSpinitronStore((s) => s.restoreBackup);
  const pushToast = useSpinitronStore((s) => s.pushToast);

  const activeWheel = workspace.wheels[workspace.activeWheelId];

  // Wheel of Names API key flow
  const [apiKey, setApiKey] = useState('');
  const [fetchingProfile, setFetchingProfile] = useState(false);
  const [discoveredWheels, setDiscoveredWheels] = useState<Wheel[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [wofnError, setWofnError] = useState<string | null>(null);

  // Wheel of Names URLs flow
  const [wofnUrlsText, setWofnUrlsText] = useState('');
  const [fetchingUrls, setFetchingUrls] = useState(false);

  // File / raw paste flow
  const [rawPaste, setRawPaste] = useState('');
  const [backupMode, setBackupMode] = useState<'merge' | 'replace'>('merge');
  const [dragActive, setDragActive] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleFetchProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = apiKey.trim();
    if (!key) return;
    setWofnError(null);
    setFetchingProfile(true);
    try {
      const res = await importWheelOfNamesProfile(key);
      const parsed = parseImportedContent(JSON.stringify(res.rawPayload), 'Wheel of Names');
      if (parsed.kind === 'wheels' && parsed.wheels.length > 0) {
        setDiscoveredWheels(parsed.wheels);
        setSelectedIds(new Set(parsed.wheels.map((w) => w.id)));
        setApiKey(''); // Clear API key immediately from state
      } else {
        setWofnError(
          parsed.kind === 'error'
            ? parsed.message
            : 'No wheels found on that Wheel of Names account.',
        );
      }
    } catch (err) {
      setWofnError(
        err instanceof Error ? err.message : 'Could not fetch Wheel of Names profile.',
      );
    } finally {
      setFetchingProfile(false);
    }
  };

  const handleImportSelectedWofN = () => {
    const chosen = discoveredWheels.filter((w) => selectedIds.has(w.id));
    if (chosen.length === 0) return;
    importWheels(chosen, 'merge');
    setDiscoveredWheels([]);
    setSelectedIds(new Set());
    setOpen(false);
  };

  const handleImportWofNUrls = async () => {
    const lines = wofnUrlsText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    setWofnError(null);
    setFetchingUrls(true);
    const collected: Wheel[] = [];
    const errors: string[] = [];

    for (const line of lines.slice(0, 20)) {
      const inspected = inspectWheelOfNamesUrl(line);
      if (inspected.type === 'invalid') {
        errors.push(`${line}: ${inspected.error}`);
      } else if (inspected.type === 'query-wheel') {
        collected.push(inspected.wheel);
      } else {
        try {
          const res = await importWheelOfNamesShareUrl(inspected.url);
          const parsed = parseImportedContent(JSON.stringify(res.rawPayload), 'Shared Wheel');
          if (parsed.kind === 'wheels') {
            collected.push(...parsed.wheels);
          } else {
            errors.push(`${line}: Could not read wheel entries.`);
          }
        } catch (err) {
          errors.push(
            `${line}: ${err instanceof Error ? err.message : 'Failed to fetch link'}`,
          );
        }
      }
    }

    setFetchingUrls(false);

    if (collected.length > 0) {
      importWheels(collected, 'merge');
      setWofnUrlsText('');
      if (errors.length === 0) {
        setOpen(false);
      }
    }
    if (errors.length > 0) {
      setWofnError(errors.slice(0, 3).join(' · '));
    }
  };

  const processImportedText = (text: string, filename = 'Imported Wheel') => {
    const result = parseImportedContent(text, filename);
    if (result.kind === 'error') {
      pushToast(result.message, { variant: 'warning' });
      return;
    }
    if (result.kind === 'spinitron-backup') {
      restoreBackup(result.workspace, backupMode);
      setRawPaste('');
      setOpen(false);
      return;
    }
    importWheels(result.wheels, 'merge');
    setRawPaste('');
    setOpen(false);
  };

  const handleFileList = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file) return;
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      pushToast('File exceeds the 5 MB upload limit.', { variant: 'warning' });
      return;
    }
    try {
      const text = await file.text();
      processImportedText(text, file.name);
    } catch {
      pushToast('Could not read the selected file.', { variant: 'danger' });
    }
  };

  const handleExportAll = () => {
    const json = buildBackupJson(workspace);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`spinitron-workspace-${stamp}.spinitron.json`, json);
    pushToast('Full workspace backup downloaded', { variant: 'success' });
  };

  const handleExportActive = () => {
    if (!activeWheel) return;
    const json = buildSingleWheelBackupJson(activeWheel.id, workspace);
    const slug =
      activeWheel.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'wheel';
    triggerFileDownload(`${slug}.spinitron.json`, json);
    pushToast(`Exported "${activeWheel.title}"`, { variant: 'success' });
  };

  const handleCopyPlainText = async () => {
    if (!activeWheel) return;
    const lines = activeWheel.options
      .map((o) =>
        !activeWheel.autoNormalize && o.weightMode === 'manual' && o.manualWeight !== 1
          ? `${o.label}, ${o.manualWeight}`
          : o.label,
      )
      .join('\n');
    try {
      await navigator.clipboard.writeText(lines);
      setCopiedText(true);
      pushToast('Active wheel options copied as plain text', { variant: 'success' });
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedText(false);
      }, 2000);
    } catch {
      pushToast('Clipboard access was denied.', { variant: 'warning' });
    }
  };

  return (
    <DraggableSheet
      open
      onClose={() => setOpen(false)}
      title="Import & Export"
      subtitle="Bring in Wheel of Names lists, backup files, or export yours"
      maxWidthClass="lg:max-w-[520px]"
    >
      <div className="space-y-6">
        {/* 1. Import from Wheel of Names */}
        <section className="space-y-2.5">
          <h3
            className="font-display text-base font-semibold tracking-[-0.015em]"
            style={{ color: 'var(--text-primary)' }}
          >
            Import from Wheel of Names
          </h3>

          <div
            className="rounded-2xl border p-4 space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {/* Option A: API Key */}
            <form onSubmit={handleFetchProfile} className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                <KeyRound className="h-3.5 w-3.5" style={{ color: 'var(--metal-mid)' }} />
                <span>Fetch Saved Wheels by API Key</span>
              </div>
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                Generate a key at wheelofnames.com/api-doc. Your key is used once for this import
                and never stored.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Paste Wheel of Names API key..."
                  aria-label="Wheel of Names API key"
                  className="flex-1 min-w-0 rounded-xl border px-3 py-2 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-base)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="submit"
                  disabled={!apiKey.trim() || fetchingProfile}
                  className="pressable accent-hover rounded-xl px-3.5 py-2 text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-45"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--text-on-accent)',
                  }}
                >
                  {fetchingProfile ? 'Loading...' : 'Fetch Wheels'}
                </button>
              </div>
            </form>

            {/* Discovered profile wheels preview */}
            {discoveredWheels.length > 0 && (
              <div
                className="space-y-2.5 pt-3"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Found {discoveredWheels.length} wheels
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedIds.size === discoveredWheels.length) {
                        setSelectedIds(new Set());
                      } else {
                        setSelectedIds(new Set(discoveredWheels.map((w) => w.id)));
                      }
                    }}
                    className="underline underline-offset-2 cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {selectedIds.size === discoveredWheels.length ? 'Clear all' : 'Select all'}
                  </button>
                </div>

                <div className="max-h-44 overflow-y-auto space-y-1.5">
                  {discoveredWheels.map((w) => {
                    const checked = selectedIds.has(w.id);
                    return (
                      <label
                        key={w.id}
                        className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-base)',
                          borderColor: checked ? 'var(--border-strong)' : 'var(--border-subtle)',
                        }}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = new Set(selectedIds);
                              if (checked) next.delete(w.id);
                              else next.add(w.id);
                              setSelectedIds(next);
                            }}
                          />
                          <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                            {w.title}
                          </span>
                        </span>
                        <span className="font-mono-num shrink-0" style={{ color: 'var(--text-muted)' }}>
                          {w.options.length} items
                        </span>
                      </label>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={handleImportSelectedWofN}
                  className="pressable accent-hover w-full rounded-full py-2 text-xs font-semibold cursor-pointer disabled:opacity-45"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--text-on-accent)',
                  }}
                >
                  Import {selectedIds.size} Selected {selectedIds.size === 1 ? 'Wheel' : 'Wheels'}
                </button>
              </div>
            )}

            {/* Option B: Share URLs */}
            <div
              className="space-y-2 pt-3"
              style={{ borderTop: '1px solid var(--border-subtle)' }}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                <Link2 className="h-3.5 w-3.5" style={{ color: 'var(--metal-mid)' }} />
                <span>Import Wheel of Names Share Links</span>
              </div>
              <textarea
                value={wofnUrlsText}
                onChange={(e) => setWofnUrlsText(e.target.value)}
                rows={2}
                placeholder={'Paste one URL per line:\nhttps://wheelofnames.com/abc-123\nhttps://wheelofnames.com/view?entries=A,B,C'}
                aria-label="Wheel of Names share URLs"
                className="w-full resize-y rounded-xl border p-2.5 text-xs leading-relaxed"
                style={{
                  backgroundColor: 'var(--bg-base)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="button"
                disabled={!wofnUrlsText.trim() || fetchingUrls}
                onClick={() => void handleImportWofNUrls()}
                className="pressable surface-hover inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <Globe className="h-3.5 w-3.5" />
                {fetchingUrls ? 'Importing links...' : 'Import Share Links'}
              </button>
            </div>

            {wofnError && (
              <p role="alert" className="text-xs" style={{ color: 'var(--status-warning)' }}>
                {wofnError}
              </p>
            )}
          </div>
        </section>

        {/* 2. Import File or Text */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3
              className="font-display text-base font-semibold tracking-[-0.015em]"
              style={{ color: 'var(--text-primary)' }}
            >
              Import File or Text
            </h3>

            <div
              role="group"
              aria-label="Backup restore mode"
              className="inline-flex rounded-full border p-0.5"
              style={{
                backgroundColor: 'var(--bg-base)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <button
                type="button"
                aria-pressed={backupMode === 'merge'}
                onClick={() => setBackupMode('merge')}
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer"
                style={{
                  backgroundColor:
                    backupMode === 'merge' ? 'var(--bg-surface-elevated)' : 'transparent',
                  color: backupMode === 'merge' ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                Merge
              </button>
              <button
                type="button"
                aria-pressed={backupMode === 'replace'}
                onClick={() => setBackupMode('replace')}
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer"
                style={{
                  backgroundColor:
                    backupMode === 'replace' ? 'var(--bg-surface-elevated)' : 'transparent',
                  color: backupMode === 'replace' ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                Replace
              </button>
            </div>
          </div>

          <div
            className="rounded-2xl border p-4 space-y-3.5"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {/* Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                void handleFileList(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className="pressable flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed px-4 py-5 text-center cursor-pointer"
              style={{
                backgroundColor: dragActive ? 'var(--accent-soft)' : 'var(--bg-base)',
                borderColor: dragActive ? 'var(--accent)' : 'var(--border-strong)',
              }}
            >
              <Upload className="h-5 w-5" style={{ color: 'var(--metal-mid)' }} />
              <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                Drop a file here or click to browse
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Supports .spinitron.json, .wheel, .json, .csv, and .txt
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.wheel,.csv,.txt,application/json,text/plain,text/csv"
                className="hidden"
                onChange={(e) => {
                  void handleFileList(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            {/* Raw paste */}
            <div className="space-y-2">
              <textarea
                value={rawPaste}
                onChange={(e) => setRawPaste(e.target.value)}
                rows={3}
                placeholder="Or paste raw JSON, CSV, or one option per line..."
                aria-label="Paste JSON, CSV, or plain text options"
                className="w-full resize-y rounded-xl border p-2.5 text-xs leading-relaxed"
                style={{
                  backgroundColor: 'var(--bg-base)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="button"
                disabled={!rawPaste.trim()}
                onClick={() => processImportedText(rawPaste, 'Pasted Wheel')}
                className="pressable accent-hover inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--text-on-accent)',
                }}
              >
                <FileJson className="h-3.5 w-3.5" />
                Import Pasted Content
              </button>
            </div>
          </div>
        </section>

        {/* 3. Export Config */}
        <section className="space-y-2.5">
          <h3
            className="font-display text-base font-semibold tracking-[-0.015em]"
            style={{ color: 'var(--text-primary)' }}
          >
            Export Config
          </h3>

          <div
            className="rounded-2xl border p-4 space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={handleExportAll}
              className="pressable surface-hover flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <span className="flex items-center gap-2.5 text-xs font-semibold">
                <Download className="h-4 w-4" style={{ color: 'var(--metal-mid)' }} />
                Download Full Workspace Backup
              </span>
              <span className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {workspace.wheelOrder.length} wheels
              </span>
            </button>

            {activeWheel && (
              <>
                <button
                  type="button"
                  onClick={handleExportActive}
                  className="pressable surface-hover flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span className="flex items-center gap-2.5 text-xs font-semibold truncate">
                    <FileJson className="h-4 w-4 shrink-0" style={{ color: 'var(--metal-mid)' }} />
                    <span className="truncate">
                      Export &ldquo;{activeWheel.title}&rdquo; + Linked Sub-Wheels
                    </span>
                  </span>
                  <span className="text-[11px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                    .spinitron.json
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyPlainText()}
                  className="pressable surface-hover flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span className="flex items-center gap-2.5 text-xs font-semibold">
                    {copiedText ? (
                      <Check className="h-4 w-4" style={{ color: 'var(--status-success)' }} />
                    ) : (
                      <ClipboardCopy className="h-4 w-4" style={{ color: 'var(--metal-mid)' }} />
                    )}
                    Copy Active Wheel Options as Plain Text
                  </span>
                  <span className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {activeWheel.options.length} lines
                  </span>
                </button>
              </>
            )}
          </div>
        </section>
      </div>
    </DraggableSheet>
  );
}
