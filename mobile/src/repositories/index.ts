import { syncNow, type SyncResult } from '@/sync/syncService';
import { sqliteRepository } from './sqliteRepository';
import type { Change, FarmRepository, TableName, Tables, Undo } from './types';

/** Screens talk only to this: the farm's records in SQLite, and sending them to the server. */
class FarmDataRepository implements FarmRepository {
  list<K extends TableName>(table: K): Promise<Tables[K][]> {
    return sqliteRepository.list(table);
  }

  find<K extends TableName>(table: K, ids: string[]): Promise<Tables[K][]> {
    return sqliteRepository.find(table, ids);
  }

  commit(changes: Change[]): Promise<Undo> {
    return sqliteRepository.commit(changes);
  }

  pendingCount(): Promise<number> {
    return sqliteRepository.pendingCount();
  }

  async sync(): Promise<SyncResult> {
    try {
      return await syncNow();
    } finally {
      sqliteRepository.resetFeedCatchUp();
    }
  }
}

export const repository = new FarmDataRepository();
