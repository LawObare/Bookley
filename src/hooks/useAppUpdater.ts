import { useCallback, useEffect, useRef, useState } from 'react';
import type { Update } from '@tauri-apps/plugin-updater';

export type UpdaterStatus = 'idle' | 'checking' | 'available' | 'downloading' | 'error';

export type CheckNowResult =
  | { state: 'available'; version: string }
  | { state: 'up-to-date' }
  | { state: 'error'; message: string }
  | { state: 'unsupported' };

function isTauriDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  return '__TAURI_INTERNALS__' in window;
}

/**
 * Silent, opt-in desktop auto-updater backed by `@tauri-apps/plugin-updater` and GitHub Releases.
 * Completely inert on web, Android, and jsdom tests.
 */
export function useAppUpdater() {
  const isSupported = isTauriDesktop();
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [status, setStatus] = useState<UpdaterStatus>('idle');
  const [progressPct, setProgressPct] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const updateRef = useRef<Update | null>(null);

  const releaseHandle = useCallback(() => {
    const handle = updateRef.current;
    updateRef.current = null;
    if (handle) {
      void handle.close().catch(() => {});
    }
  }, []);

  const performCheck = useCallback(
    async (silent: boolean): Promise<CheckNowResult> => {
      if (!isSupported) return { state: 'unsupported' };
      if (!silent) {
        setStatus('checking');
        setError(null);
      }
      try {
        const { check } = await import('@tauri-apps/plugin-updater');
        const next = await check();
        if (!next) {
          releaseHandle();
          setAvailableVersion(null);
          setStatus('idle');
          return { state: 'up-to-date' };
        }
        releaseHandle();
        updateRef.current = next;
        setAvailableVersion(next.version);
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
    },
    [isSupported, releaseHandle],
  );

  // Silent background check shortly after launch (never blocks startup or errors offline)
  useEffect(() => {
    if (!isSupported) return;
    const timer = window.setTimeout(() => {
      void performCheck(true);
    }, 4000);
    return () => {
      window.clearTimeout(timer);
      releaseHandle();
    };
  }, [isSupported, performCheck, releaseHandle]);

  const checkNow = useCallback(() => performCheck(false), [performCheck]);

  const installUpdate = useCallback(async () => {
    const handle = updateRef.current;
    if (!handle || status === 'downloading') return;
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
  }, [status, releaseHandle]);

  const dismiss = useCallback(() => {
    if (status === 'downloading') return;
    setDismissed(true);
  }, [status]);

  return {
    isSupported,
    availableVersion: dismissed ? null : availableVersion,
    status,
    progressPct,
    error,
    checkNow,
    installUpdate,
    dismiss,
  };
}
