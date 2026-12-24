import { mockRepository } from '@/mocks/mockRepository';
import { getAppState } from '@/store/appStore';
import { syncNow } from '@/sync/syncService';
import { isSqliteTable, sqliteRepository } from './sqliteRepository';
import type { Change, FarmRepository, TableName, Tables, Undo } from './types';

/**
 * Screens talk only to this repository. Tables are moving from sample data to SQLite one area
 * at a time: those listed in SQLITE_TABLES (sqliteRepository.ts) are real and sync to the
 * server, the others still come from the in-memory sample data.
 */
class FarmDataRepository implements FarmRepository {
  list<K extends TableName>(table: K): Promise<Tables[K][]> {
    return isSqliteTable(table)
      ? (sqliteRepository.list(table) as Promise<Tables[K][]>)
      : mockRepository.list(table);
  }

  async commit(changes: Change[]): Promise<Undo> {
    const real = changes.filter(c => isSqliteTable(c.table));
    const sample = changes.filter(c => !isSqliteTable(c.table));
    // SQLite first (one transaction). If the sample part then fails, take the SQLite part back
    // so the screen never shows half a save.
    const undoReal = await sqliteRepository.commit(real);
    let undoSample: Undo;
    try {
      undoSample = sample.length ? await mockRepository.commit(sample) : async () => {};
    } catch (err) {
      await undoReal();
      throw err;
    }
    return async () => {
      await undoSample();
      await undoReal();
    };
  }

  async pendingCount(): Promise<number> {
    const [real, sample] = await Promise.all([
      sqliteRepository.pendingCount(),
      mockRepository.pendingCount(),
    ]);
    return real + sample;
  }

  /** Real push/pull for the SQLite tables (needs a server login), then the sample data. */
  async sync(): Promise<void> {
    const { token } = getAppState();
    if (token && token !== 'dev-offline') {
      await syncNow();
      sqliteRepository.resetFeedCatchUp();
    }
    await mockRepository.sync();
  }
}

export const repository: FarmRepository = new FarmDataRepository();
