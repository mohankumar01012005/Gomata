/** Tells the automatic sync that something was saved. Kept apart so the data layer needs no more. */
type Listener = () => void;
const listeners = new Set<Listener>();

export const syncSoon = (): void => listeners.forEach(fn => fn());

export function onSyncSoon(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
