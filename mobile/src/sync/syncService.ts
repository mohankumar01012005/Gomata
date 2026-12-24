/**
 * Offline-first sync (skeleton).
 *
 * Every local write sets `updated_at = now` (soft deletes set `deleted_at` too), so:
 *  1. PUSH: send rows with updated_at > last_pushed_at to POST /sync/push.
 *  2. PULL: GET /sync/pull?since=last_pulled_at and upsert rows locally,
 *     keeping whichever version has the newer updated_at (last-write-wins).
 *
 * Known skeleton limitations (fine for Phase 1, to revisit):
 *  - Pulled rows may be pushed back once (harmless: the server ignores rows that are not newer).
 *  - Relies on device clocks being roughly right; a server change-sequence would remove that.
 */
import { getTableColumns, gt, sql } from 'drizzle-orm';
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { api } from '@/api/client';
import { db } from '@/db/client';
import { kvGet, kvSet } from '@/db/kv';
import { syncTables, type SyncTableName } from '@/db/schema';
import { getAppState } from '@/store/appStore';
import { nowIso } from '@/utils/id';

export const KEY_LAST_PUSHED = 'sync.last_pushed_at';
const KEY_LAST_PULLED = 'sync.last_pulled_at';
const EPOCH = new Date(0).toISOString();
const PUSH_BATCH = 500; // must match server MAX_ROWS_PER_TABLE
const UPSERT_CHUNK = 50; // keep SQLite bound-parameter count small

type Row = Record<string, unknown>;
type Changes = Partial<Record<SyncTableName, Row[]>>;
type SyncedTable = SQLiteTable & { id: SQLiteColumn; updated_at: SQLiteColumn };

interface PushResponse {
  ok: boolean;
  applied: Partial<Record<SyncTableName, number>>;
  rejected: { table: string; id: string; reason: string }[];
  server_time: string;
}

interface PullResponse {
  changes: Changes;
  server_time: string;
  has_more: boolean;
}

export interface SyncResult {
  pushed: number;
  pulled: number;
  rejected: number;
}

const tableEntries = () => Object.entries(syncTables) as [SyncTableName, SyncedTable][];

/** Collect local rows changed since the last successful push. */
async function collectLocalChanges(since: string): Promise<Changes> {
  const changes: Changes = {};
  for (const [name, table] of tableEntries()) {
    const rows = (await db.select().from(table).where(gt(table.updated_at, since))) as Row[];
    if (rows.length) changes[name] = rows;
  }
  return changes;
}

async function push(): Promise<{ pushed: number; rejected: number }> {
  const since = (await kvGet(KEY_LAST_PUSHED)) ?? EPOCH;
  const startedAt = nowIso();
  const changes = await collectLocalChanges(since);

  let pushed = 0;
  let rejected = 0;
  // Send in batches of at most PUSH_BATCH rows per table.
  for (let offset = 0; ; offset += PUSH_BATCH) {
    const batch: Changes = {};
    for (const [name, rows] of Object.entries(changes) as [SyncTableName, Row[]][]) {
      const slice = rows.slice(offset, offset + PUSH_BATCH);
      if (slice.length) batch[name] = slice;
    }
    if (!Object.keys(batch).length) break;
    const { data } = await api.post<PushResponse>('/sync/push', { changes: batch });
    pushed += Object.values(data.applied).reduce((a, n) => a + (n ?? 0), 0);
    rejected += data.rejected.length;
  }

  await kvSet(KEY_LAST_PUSHED, startedAt);
  return { pushed, rejected };
}

/** Upsert server rows locally; only replaces a local row if the server copy is newer. */
async function applyRemoteRows(table: SyncedTable, rows: Row[]): Promise<void> {
  const cols = getTableColumns(table) as Record<string, SQLiteColumn>;
  const keys = Object.keys(cols);
  const clean = rows.map(r => Object.fromEntries(keys.filter(k => k in r).map(k => [k, r[k]])));
  const set = Object.fromEntries(
    Object.entries(cols)
      .filter(([k]) => k !== 'id')
      .map(([k, col]) => [k, sql.raw(`excluded."${col.name}"`)]),
  );

  for (let i = 0; i < clean.length; i += UPSERT_CHUNK) {
    await db
      .insert(table)
      .values(clean.slice(i, i + UPSERT_CHUNK) as never)
      .onConflictDoUpdate({
        target: table.id,
        set,
        setWhere: sql`${table.updated_at} < excluded.updated_at`,
      });
  }
}

async function pull(): Promise<number> {
  let since = (await kvGet(KEY_LAST_PULLED)) ?? EPOCH;
  let pulled = 0;
  for (;;) {
    const { data } = await api.get<PullResponse>('/sync/pull', { params: { since } });
    for (const [name, table] of tableEntries()) {
      const rows = data.changes[name];
      if (rows?.length) {
        await applyRemoteRows(table, rows);
        pulled += rows.length;
      }
    }
    since = data.server_time;
    await kvSet(KEY_LAST_PULLED, since);
    if (!data.has_more) break;
  }
  return pulled;
}

let running: Promise<SyncResult> | null = null;

/** Push local changes, then pull server changes. Concurrent calls share one run. */
export function syncNow(): Promise<SyncResult> {
  if (!getAppState().token) return Promise.reject(new Error('not_logged_in'));
  if (!running) {
    running = (async () => {
      const { pushed, rejected } = await push();
      const pulled = await pull();
      getAppState().setLastSyncAt(nowIso());
      return { pushed, pulled, rejected };
    })().finally(() => {
      running = null;
    });
  }
  return running;
}
