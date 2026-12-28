import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import type { Update } from '@tauri-apps/plugin-updater';
import {
  GITHUB_RELEASES_API_URL,
  type DesktopInstallKind,
  type UpdaterMode,
  buildDebInstallCommand,
  buildDesktopFallbackUrl,
  isAllowedReleaseUrl,
  parseAndroidReleaseUpdate,
} from './updaterUtils';

export type UpdaterStatus = 'idle' | 'checking' | 'available' | 'downloading' | 'error';

export type CheckNowResult =
  | { state: 'available'; version: string }
  | { state: 'up-to-date' }
  | { state: 'error'; message: string }
  | { state: 'unsupported' };

function detectUpdaterMode(): UpdaterMode {
  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
    return 'tauri';
  }
  if (Capacitor.isNativePlatform()) {
    return 'android';
  }
  return 'none';
}

const VALID_INSTALL_KINDS = new Set<DesktopInstallKind>([
  'appimage',
  'deb',
  'nsis',
  'msi',
  'flatpak',
  'snap',
  'other',
]);

/**
 * Silent, opt-in cross-platform updater backed by:
 * - Tauri v2 (`@tauri-apps/plugin-updater`) on Linux and Windows desktop (AppImage, `.deb`, NSIS, and MSI self-updates; Flatpak/Snap link to release).
 * - GitHub Releases API (read-only, no custom headers) on Capacitor Android with direct APK link.
 * Completely inert on web browsers and jsdom tests.
 */
export function useAppUpdater() {
  const mode = detectUpdaterMode();
  const isSupported = mode !== 'none';
  const currentVersion = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';

  const [installKind, setInstallKind] = useState<DesktopInstallKind>('other');
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [debInstallCommand, setDebInstallCommand] = useState<string | null>(null);
  const [status, setStatus] = useState<UpdaterStatus>('idle');
  const [progressPct, setProgressPct] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  const updateRef = useRef<Update | null>(null);
  const installKindRef = useRef<DesktopInstallKind | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const canSelfInstall =
    mode === 'tauri' &&
    (installKind === 'appimage' ||
      installKind === 'deb' ||
      installKind === 'nsis' ||
      installKind === 'msi');

  const releaseHandle = useCallback(() => {
    const handle = updateRef.current;
    updateRef.current = null;
    if (handle) {
      void handle.close().catch(() => {});
    }
  }, []);

  const resolveInstallKind = useCallback(async (): Promise<DesktopInstallKind> => {
    if (mode !== 'tauri') return 'other';
    if (installKindRef.current) return installKindRef.current;
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const raw = await invoke<string>('desktop_install_kind');
      const resolved: DesktopInstallKind = VALID_INSTALL_KINDS.has(raw as DesktopInstallKind)
        ? (raw as DesktopInstallKind)
        : 'other';
      installKindRef.current = resolved;
      setInstallKind(resolved);
      return resolved;
    } catch {
      installKindRef.current = 'other';
      setInstallKind('other');
      return 'other';
    }
  }, [mode]);

  const performCheck = useCallback(
    async (silent: boolean): Promise<CheckNowResult> => {
      if (!isSupported) return { state: 'unsupported' };
      if (!silent) {
        setStatus('checking');
        setError(null);
      }

      if (mode === 'tauri') {
        try {
          const kind = await resolveInstallKind();
          if (silent && (kind === 'flatpak' || kind === 'snap')) {
            return { state: 'unsupported' };
          }
          const { check } = await import('@tauri-apps/plugin-updater');
          const next = await check();
          if (!next) {
            releaseHandle();
            setAvailableVersion(null);
            setDownloadUrl(null);
            setDebInstallCommand(null);
            setStatus('idle');
            return { state: 'up-to-date' };
          }
          releaseHandle();
          updateRef.current = next;
          setAvailableVersion(next.version);
          setDownloadUrl(buildDesktopFallbackUrl(next.version, kind));
          setDebInstallCommand(kind === 'deb' ? buildDebInstallCommand(next.version) : null);
          setDismissed(false);
          setStatus('available');
          return { state: 'available', version: next.version };
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Could not check for updates.';
          if (!silent) {
            setError(msg);
            setStatus('error');
          }
          return { state: 'error', message: msg };
        }
      }

      // Android: plain GET with no custom headers to avoid CORS preflights.
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 10_000);
      try {
        const res = await fetch(GITHUB_RELEASES_API_URL, { signal: controller.signal });
        if (!res.ok) {
          throw new Error(`Update check failed (HTTP ${res.status})`);
        }
        const parsed = parseAndroidReleaseUpdate(await res.json(), currentVersion);
        if (!parsed) {
          setAvailableVersion(null);
          setDownloadUrl(null);
          setDebInstallCommand(null);
          setStatus('idle');
          return { state: 'up-to-date' };
        }
        setAvailableVersion(parsed.version);
        setDownloadUrl(parsed.downloadUrl);
        setDebInstallCommand(null);
        setDismissed(false);
        setStatus('available');
        return { state: 'available', version: parsed.version };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not check for updates.';
        if (!silent) {
          setError(msg);
          setStatus('error');
        }
        return { state: 'error', message: msg };
      } finally {
        window.clearTimeout(timeoutId);
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [currentVersion, isSupported, mode, releaseHandle, resolveInstallKind],
  );

  // Silent background check shortly after launch (never blocks startup or errors offline)
  useEffect(() => {
    if (!isSupported) return;
    const timer = window.setTimeout(() => {
      void performCheck(true);
    }, 4000);
    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
      releaseHandle();
    };
  }, [isSupported, performCheck, releaseHandle]);

  const checkNow = useCallback(() => performCheck(false), [performCheck]);

  const installUpdate = useCallback(async () => {
    const handle = updateRef.current;
    if (!handle || !canSelfInstall || status === 'downloading') return;
    setStatus('downloading');
    setProgressPct(0);
    setError(null);
    let totalBytes = 0;
    let downloadedBytes = 0;
    try {
      await handle.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          totalBytes = event.data.contentLength ?? 0;
          downloadedBytes = 0;
          setProgressPct(0);
        } else if (event.event === 'Progress') {
          downloadedBytes += event.data.chunkLength;
          if (totalBytes > 0) {
            setProgressPct(Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)));
          }
        } else if (event.event === 'Finished') {
          setProgressPct(100);
        }
      });
      releaseHandle();
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Update installation failed.';
      setError(msg);
      setStatus('error');
    }
  }, [canSelfInstall, releaseHandle, status]);

  const openDownload = useCallback(async () => {
    if (!downloadUrl || !isAllowedReleaseUrl(downloadUrl)) return;
    if (mode === 'tauri') {
      try {
        const { invoke } = await import('@tauri-apps/api/core');
        await invoke('open_release_url', { url: downloadUrl });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not open release page.';
        setError(msg);
        setStatus('error');
      }
      return;
    }
    window.open(downloadUrl, '_blank', 'noopener,noreferrer');
  }, [downloadUrl, mode]);

  const dismiss = useCallback(() => {
    if (status === 'downloading') return;
    setDismissed(true);
  }, [status]);

  return {
    isSupported,
    mode,
    installKind,
    canSelfInstall,
    availableVersion: dismissed ? null : availableVersion,
    downloadUrl,
    debInstallCommand,
    status,
    progressPct,
    error,
    checkNow,
    installUpdate,
    openDownload,
    dismiss,
  };
}
