import type { StateStorage } from 'zustand/middleware';
import { kvDelete, kvGet, kvSet } from '@/db/kv';

/** Zustand persist storage backed by the local SQLite `kv` table (no extra native module). */
export const kvStorage: StateStorage = {
  getItem: name => kvGet(name),
  setItem: (name, value) => kvSet(name, value),
  removeItem: name => kvDelete(name),
};
