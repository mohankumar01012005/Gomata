/**
 * Offline-first sync. One run does, in this order:
 *  1. who am I: which farm, which role, a fresh login pass when it is due
 *  2. farm details (the owner sends them, everybody else gets them)
 *  3. photos: upload new files
 *  4. push: rows in the outbox. A row leaves the outbox when the server accepted that version
 *  5. pull: everything the server received since our last number (cursor), from all phones
 *
 * Conflicts: the newest `updated_at` wins. A row that is still in our outbox is only replaced
 * by a newer one; any other row simply becomes what the server says.
 */
import { and, eq, getTableColumns, inArray, not, like, isNotNull, sql } from 'drizzle-orm';
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { fetchMe, saveMe } from '@/api/auth';
import { api } from '@/api/client';
import { saveFarm } from '@/api/farm';
import { db, getRawDb } from '@/db/client';
import { kvGet, kvSet } from '@/db/kv';
import { animals, outbox, syncTables, type SyncTableName } from '@/db/schema';
import { isUploaded, PhotoGone, uploadPhoto } from '@/media/photos';
import { getAppState, useAppStore, type SessionFarm } from '@/store/appStore';
import { laterThan, nowIso } from '@/utils/id';
import { farmPart, fromFarm, isMember } from '@/utils/session';

const cursorKey = (farmId: string) => `sync.cursor.${farmId}`;
const detailsKey = (farmId: string) => `sync.farm.${farmId}`;
/** While this key exists the triggers do not fill the outbox (see migration 0003). */
const APPLYING = 'sync.applying';
const PUSH_BATCH = 400; // rows in one request; the server takes at most 500 per table
const UPSERT_CHUNK = 50; // keep SQLite bound-parameter count small

type Row = Record<string, unknown> & { id: string; updated_at: string };
type Changes = Partial<Record<SyncTableName, Row[]>>;
type SyncedTable = SQLiteTable & {
  id: SQLiteColumn;
  farm_id: SQLiteColumn;
  updated_at: SQLiteColumn;
};
type Statement = { sql: string; params: unknown[] };
type Scalar = string | number | boolean | null;

interface PushResponse {
  rejected: { table: string; id: string; reason: string }[];
}
interface PullResponse {
  changes: Changes;
  cursor: number;
  has_more: boolean;
}
export interface SyncResult {
  pushed: number;
  pulled: number;
  /** Rows and photos the server did not take. They stay in the outbox and are tried again. */
  rejected: number;
  /** Set when we were moved to another farm, such as after being removed from a family farm. */
  movedTo: SessionFarm | null;
}

/** Tables with rows on this phone that a sync changed, until the screens have read them. */
const touched = new Set<SyncTableName>();
export function takeTouched(): SyncTableName[] {
  const names = [...touched];
  touched.clear();
  return names;
}

const tableEntries = () => Object.entries(syncTables) as unknown as [SyncTableName, SyncedTable][];

async function inTransaction(statements: Statement[]): Promise<void> {
  await getRawDb().transaction(async tx => {
    for (const s of statements) await tx.execute(s.sql, s.params as Scalar[]);
  });
}

/** 1. Which farm the server says we are on. Somebody may have removed us. */
async function refreshSession(): Promise<SessionFarm | null> {
  const before = getAppState();
  const me = await fetchMe();
  const state = getAppState();
  if (state.user?.id !== me.user.id) throw new Error('user_changed'); // logged out meanwhile
  state.setSession({ token: me.token ?? state.token!, user: me.user, farm: me.farm });
  if (!before.farm || before.farm.id === me.farm?.id) return null;
  if (isMember(before.farm)) await forgetFarm(before.farm.id);
  return me.farm;
}

/** Takes the rows of a farm we no longer belong to off this phone. */
export async function forgetFarm(farmId: string): Promise<void> {
  tableEntries().forEach(([name]) => touched.add(name));
  await inTransaction([
    ...tableEntries().map(([name]) => ({
      sql: `DELETE FROM "${name}" WHERE farm_id = ?`,
      params: [farmId],
    })),
    { sql: 'DELETE FROM outbox WHERE farm_id = ?', params: [farmId] },
    { sql: 'DELETE FROM kv WHERE key IN (?, ?)', params: [cursorKey(farmId), detailsKey(farmId)] },
  ]);
}

/** 2. Name, village, phone and UPI ID on the bills are the same on every phone. */
async function syncDetails(farm: SessionFarm): Promise<void> {
  const { profile, user, language, setProfile } = getAppState();
  // Each phone sends its language only after a change, so two phones do not undo each other.
  const langKey = `sync.language.${user?.id}`;
  const lang = language ?? 'en';
  const name = profile.name || user?.name;
  if (user && name && (name !== user.name || (await kvGet(langKey)) !== lang)) {
    await saveMe({ name, language: lang });
    await kvSet(langKey, lang);
    // What the server knows now, to see the next change on this or another phone.
    const now = getAppState().user;
    if (now?.id === user.id) useAppStore.setState({ user: { ...now, name, language: lang } });
  }
  if (isMember(farm)) return; // setSession already took the farm's details
  const mine = JSON.stringify(farmPart(profile));
  const sent = await kvGet(detailsKey(farm.id));
  if (mine === sent) {
    // Nothing new here: take what the owner changed on another phone.
    if (farm.village) setProfile(fromFarm(farm));
    await kvSet(detailsKey(farm.id), JSON.stringify(farmPart(getAppState().profile)));
  } else if (profile.village) {
    await saveFarm(farmPart(profile));
    await kvSet(detailsKey(farm.id), mine);
  }
}

/** 3. Uploads photos that are only on this phone. Returns how many did not work. */
async function uploadPhotos(farmId: string): Promise<number> {
  const rows = await db
    .select({ id: animals.id, uri: animals.photo_url, updated_at: animals.updated_at })
    .from(animals)
    .where(
      and(
        eq(animals.farm_id, farmId),
        isNotNull(animals.photo_url),
        not(like(animals.photo_url, 'media:%')),
      ),
    );
  let failed = 0;
  for (const { id, uri, updated_at } of rows) {
    if (!uri) continue;
    let stored: string | null;
    try {
      stored = await uploadPhoto(farmId, uri);
    } catch (err) {
      if (!(err instanceof PhotoGone)) {
        failed += 1;
        continue;
      }
      stored = null;
    }
    // Only when the farmer has not picked another photo in the meantime.
    await db
      .update(animals)
      .set({ photo_url: stored, updated_at: laterThan(updated_at) })
      .where(and(eq(animals.id, id), eq(animals.photo_url, uri)));
    touched.add('animals');
  }
  return failed;
}

const isLocalPhoto = (row: Row) => typeof row.photo_url === 'string' && !isUploaded(row.photo_url);

/** 4. Sends the outbox, parents before children. */
async function push(
  farmId: string,
): Promise<{ pushed: number; rejected: number; sent: Map<string, string> }> {
  const todo: { name: SyncTableName; row: Row }[] = [];
  for (const [name, table] of tableEntries()) {
    const waiting = db
      .select({ id: outbox.row_id })
      .from(outbox)
      .where(and(eq(outbox.table_name, name), eq(outbox.farm_id, farmId)));
    const rows = (await db.select().from(table).where(inArray(table.id, waiting))) as Row[];
    todo.push(...rows.map(row => ({ name, row })));
  }

  const send = async (list: typeof todo): Promise<typeof todo> => {
    const refused: typeof todo = [];
    for (let i = 0; i < list.length; i += PUSH_BATCH) {
      const batch = list.slice(i, i + PUSH_BATCH);
      const changes: Changes = {};
      for (const { name, row } of batch) {
        // A path on this phone means nothing elsewhere. The photo follows when it is uploaded.
        (changes[name] ??= []).push(isLocalPhoto(row) ? { ...row, photo_url: null } : row);
      }
      const { data } = await api.post<PushResponse>('/sync/push', { changes });
      const bad = new Set(data.rejected.map(r => `${r.table}:${r.id}`));
      const isBad = ({ name, row }: (typeof todo)[number]) =>
        bad.has(`${name}:${row.id}`) || bad.has(`${name}:*`);
      refused.push(...batch.filter(isBad));
      await inTransaction(
        batch
          .filter(b => !isBad(b) && !isLocalPhoto(b.row))
          .map(({ name, row }) => ({
            // Not when it was edited again while we were sending.
            sql: 'DELETE FROM outbox WHERE table_name = ? AND row_id = ? AND updated_at = ?',
            params: [name, row.id, row.updated_at],
          })),
      );
    }
    return refused;
  };

  let refused = await send(todo);
  // A calf can be sent before its mother. The second time the mother is there.
  if (refused.length) refused = await send(refused);
  const sent = new Map(todo.map(({ name, row }) => [`${name}:${row.id}`, row.updated_at]));
  return { pushed: todo.length - refused.length, rejected: refused.length, sent };
}

/** SQL that makes local rows equal to the server's, except where ours is newer and unsent. */
function applyRows(name: SyncTableName, table: SyncedTable, rows: Row[]): Statement[] {
  const cols = getTableColumns(table) as Record<string, SQLiteColumn>;
  const keys = Object.keys(cols);
  const clean = rows.map(r => Object.fromEntries(keys.filter(k => k in r).map(k => [k, r[k]])));
  const set = Object.fromEntries(
    Object.entries(cols)
      .filter(([k]) => k !== 'id')
      .map(([k, col]) => [k, sql.raw(`excluded."${col.name}"`)]),
  );
  const statements: Statement[] = [];
  for (let i = 0; i < clean.length; i += UPSERT_CHUNK) {
    statements.push(
      db
        .insert(table)
        .values(clean.slice(i, i + UPSERT_CHUNK) as never)
        .onConflictDoUpdate({
          target: table.id,
          set,
          setWhere: sql`not exists (select 1 from outbox o where o.table_name = ${name}
            and o.row_id = excluded.id and o.updated_at >= excluded.updated_at)`,
        })
        .toSQL(),
    );
  }
  // Ours lost: there is nothing left to send.
  statements.push({
    sql: `DELETE FROM outbox WHERE table_name = ? AND EXISTS
      (SELECT 1 FROM "${name}" r WHERE r.id = outbox.row_id AND r.updated_at > outbox.updated_at)`,
    params: [name],
  });
  return statements;
}

/**
 * 5. Every page is saved together with its cursor: all of it or nothing.
 * `sent`: what we just pushed comes back unchanged and is no news for the screens.
 */
async function pull(farmId: string, sent: Map<string, string>): Promise<number> {
  let cursor = Number((await kvGet(cursorKey(farmId))) ?? 0);
  let pulled = 0;
  for (let more = true; more; ) {
    const { data } = await api.get<PullResponse>('/sync/pull', {
      params: { farm_id: farmId, cursor },
    });
    const statements: Statement[] = [];
    for (const [name, table] of tableEntries()) {
      const rows = data.changes[name];
      if (!rows?.length) continue;
      statements.push(...applyRows(name, table, rows));
      pulled += rows.length;
      const same = (r: Row) =>
        Date.parse(sent.get(`${name}:${r.id}`) ?? '') === Date.parse(r.updated_at);
      if (!rows.every(same)) touched.add(name);
    }
    const put = 'INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)';
    await inTransaction([
      { sql: put, params: [APPLYING, '1'] },
      ...statements,
      { sql: 'DELETE FROM kv WHERE key = ?', params: [APPLYING] },
      { sql: put, params: [cursorKey(farmId), String(data.cursor)] },
    ]);
    cursor = data.cursor;
    more = data.has_more;
  }
  return pulled;
}

let running: Promise<SyncResult> | null = null;

/** Concurrent calls share one run. */
export function syncNow(): Promise<SyncResult> {
  if (!getAppState().token) return Promise.reject(new Error('not_logged_in'));
  running ??= (async () => {
    const movedTo = await refreshSession();
    const farm = getAppState().farm;
    if (!farm) throw new Error('no_farm');
    await syncDetails(farm);
    const photosLeft = await uploadPhotos(farm.id);
    const { pushed, rejected, sent } = await push(farm.id);
    const pulled = await pull(farm.id, sent);
    getAppState().setLastSyncAt(nowIso());
    return { pushed, pulled, rejected: rejected + photosLeft, movedTo };
  })().finally(() => {
    running = null;
  });
  return running;
}
