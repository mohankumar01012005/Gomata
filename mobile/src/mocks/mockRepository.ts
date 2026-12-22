import { kvGet, kvSet } from '@/db/kv';
import type {
  BaseRow,
  Change,
  FarmRepository,
  TableName,
  Tables,
  Undo,
} from '@/repositories/types';
import { newId, nowIso, todayLocal } from '@/utils/id';
import { feedCatchUp } from '@/utils/feed';
import { buildSeed, emptyData, type Data } from './seed';

const SNAPSHOT_KEY = 'mock.data.v1';
const FARM_ID = 'mock-farm';

/**
 * In-memory repository with sample data. A copy is written to the local key/value table so
 * entries survive an app restart.
 */
class MockRepository implements FarmRepository {
  private data: Data | null = null;
  private loading: Promise<Data> | null = null;
  private lastSync = nowIso();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private caughtUpOn: string | null = null;

  private load(): Promise<Data> {
    if (this.data) return Promise.resolve(this.data);
    this.loading ??= (async () => {
      const saved = await kvGet(SNAPSHOT_KEY);
      this.data = saved ? (JSON.parse(saved) as Data) : buildSeed();
      this.lastSync = nowIso();
      return this.data;
    })().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  private async ready(): Promise<Data> {
    const data = await this.load();
    const today = todayLocal();
    if (this.caughtUpOn !== today) {
      this.caughtUpOn = today;
      // Take each past day's feed out of stock, using the plan as it is now.
      const live = <K extends TableName>(t: K) => alive(data[t]);
      const missing = feedCatchUp(
        live('feed_types'),
        live('feed_stock_txns'),
        live('feed_plans'),
        live('animals'),
        today,
      );
      this.apply(data, missing);
    }
    return data;
  }

  async list<K extends TableName>(table: K): Promise<Tables[K][]> {
    return alive((await this.ready())[table]);
  }

  /** Returns the rows as they were before, for undo. */
  private apply(
    data: Data,
    changes: Change[],
  ): { table: TableName; id: string; before: BaseRow | null }[] {
    const now = nowIso();
    // Check first, so a bad change cannot leave the others half saved.
    for (const c of changes) {
      if (c.kind === 'update' && !data[c.table].some(r => r.id === c.id)) {
        throw new Error(`No row ${c.id} in ${c.table}`);
      }
    }
    return changes.map(c => {
      const rows = data[c.table] as BaseRow[];
      if (c.kind === 'insert') {
        const id = c.row.id ?? newId();
        rows.push({
          ...c.row,
          id,
          farm_id: FARM_ID,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        });
        return { table: c.table, id, before: null };
      }
      const i = rows.findIndex(r => r.id === c.id);
      const before = rows[i] as BaseRow;
      rows[i] = { ...before, ...c.patch, updated_at: now };
      return { table: c.table, id: c.id, before };
    });
  }

  async commit(changes: Change[]): Promise<Undo> {
    const data = await this.ready();
    const done = this.apply(data, changes);
    this.saveSoon();
    return async () => {
      const now = nowIso();
      for (const { table, id, before } of done.reverse()) {
        const rows = data[table] as BaseRow[];
        const i = rows.findIndex(r => r.id === id);
        const current = rows[i];
        if (current) {
          rows[i] = before
            ? { ...before, updated_at: now }
            : { ...current, updated_at: now, deleted_at: now };
        }
      }
      this.saveSoon();
    };
  }

  async pendingCount(): Promise<number> {
    const data = await this.ready();
    return Object.values(data).reduce(
      (n, rows) => n + (rows as BaseRow[]).filter(r => r.updated_at > this.lastSync).length,
      0,
    );
  }

  /** Pretends to sync. The real push and pull live in src/sync/syncService.ts. */
  async sync(): Promise<void> {
    await this.ready();
    await new Promise<void>(resolve => setTimeout(resolve, 800));
    this.lastSync = nowIso();
  }

  /** Development helper: start with the sample farm, or with nothing to see the empty states. */
  async reset(withSample: boolean): Promise<void> {
    await this.load();
    this.data = withSample ? buildSeed() : emptyData();
    this.caughtUpOn = null;
    this.saveSoon();
  }

  private saveSoon() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      kvSet(SNAPSHOT_KEY, JSON.stringify(this.data)).catch(err =>
        console.warn('Could not save sample data', err),
      );
    }, 400);
  }
}

const alive = <T extends BaseRow>(rows: T[]): T[] => rows.filter(r => !r.deleted_at);

export const mockRepository = new MockRepository();
