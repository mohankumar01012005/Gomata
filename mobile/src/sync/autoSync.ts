import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAppStore } from '@/store/appStore';
import { useConnection } from '@/store/connection';
import { runSync } from './run';
import { onSyncSoon } from './soon';

/** Several entries in a row go out together. */
export const AFTER_SAVE_MS = 4_000;
/** Brings in what the family writes on their phones. */
export const EVERY_MS = 5 * 60_000;

/**
 * Syncs by itself while the app is open: when it opens or comes back, shortly after each save,
 * when the internet returns, and every few minutes. With the app closed, Android runs
 * background.ts instead.
 */
export function useAutoSync(): void {
  const farmId = useAppStore(s => s.farm?.id);
  useEffect(() => {
    let soon: ReturnType<typeof setTimeout> | null = null;
    const now = () => {
      if (soon) clearTimeout(soon);
      soon = null;
      void runSync();
    };
    const offSave = onSyncSoon(() => {
      if (soon) clearTimeout(soon);
      soon = setTimeout(now, AFTER_SAVE_MS);
    });
    const app = AppState.addEventListener('change', s => {
      if (s === 'active' || soon) now(); // leaving the app: do not wait any longer
    });
    const offOnline = useConnection.subscribe((s, before) => {
      if (s.online && !before.online && !s.syncing) now();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') now();
    }, EVERY_MS);
    now();
    return () => {
      if (soon) clearTimeout(soon);
      clearInterval(timer);
      offSave();
      offOnline();
      app.remove();
    };
  }, [farmId]);
}
