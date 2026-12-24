import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { config } from '@/config';

/**
 * Can we reach our own server? That is what matters for sync, and it needs no extra native
 * library. The request goes to `/`, not `/health`, so it never wakes the database.
 */
export const useConnection = create<{
  online: boolean;
  syncing: boolean;
  /** Entries the server did not take at the last sync. */
  rejected: number;
}>(() => ({
  online: true,
  syncing: false,
  rejected: 0,
}));

const CHECK_EVERY_MS = 60_000;
const TIMEOUT_MS = 5_000;

async function check() {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    await fetch(config.apiBaseUrl, { method: 'HEAD', signal: abort.signal });
    useConnection.setState({ online: true }); // any reply, even 404, means we are connected
  } catch {
    useConnection.setState({ online: false });
  } finally {
    clearTimeout(timer);
  }
}

/** Check when the app opens or comes back to the front, then once a minute while it is open. */
export function useConnectionWatcher() {
  useEffect(() => {
    void check();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void check();
    }, CHECK_EVERY_MS);
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') void check();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
}
