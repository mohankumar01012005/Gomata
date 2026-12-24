/**
 * Farm data stored in the on-device SQLite database (op-sqlite + Drizzle).
 *
 * - Every row belongs to the logged-in user's farm; list() only returns that farm's rows,
 *   so a second account on the same phone never sees the first one's animals.
 * - Every write sets updated_at, and SQLite puts the row in the outbox for sync.
 * - Deletes are soft (deleted_at), so they sync and can be undone.
 * - commit() runs all changes in one SQLite transaction: all are saved or none.
 */
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { db, getRawDb } from '@/db/client';
import { syncTables } from '@/db/schema';
import { getAppState } from '@/store/appStore';
import { feedCatchUp } from '@/utils/feed';
import { laterThan, newId, nowIso, todayLocal } from '@/utils/id';
import type { BaseRow, Change, TableName, Tables, Undo } from './types';

/** Tables whose rows live in SQLite. The rest still come from the sample-data repository. */
export const SQLITE_TABLES = [
  'animals',
  'feed_types',
  'feed_plans',
  'feed_stock_txns',
  'milk_entries',
  'breeding_events',
  'health_events',
  'transactions',
  'udhaar',
  'milk_customers',
  'milk_deliveries',
  'customer_payments',
  'bills',
  'dairy_payments',
  'reminders',
] as const;
export type SqliteTableName = (typeof SQLITE_TABLES)[number];

export const isSqliteTable = (table: TableName): table is SqliteTableName =>
  (SQLITE_TABLES as readonly string[]).includes(table);

type FarmTable = SQLiteTable & {
  id: SQLiteColumn;
  farm_id: SQLiteColumn;
  deleted_at: SQLiteColumn;
};

const tableOf = (name: SqliteTableName) => syncTables[name] as unknown as FarmTable;

/**
 * The farm new rows belong to. In a development build with the server off there is no farm
 * yet, so rows go to a local placeholder; the server rejects those if they are ever pushed.
 */
export function currentFarmId(): string {
  const { farm, user } = getAppState();
  return farm?.id ?? user?.farm_id ?? 'local';
}

/** A change in one of these can change how much feed is used today. */
const FEED_TABLES: TableName[] = ['animals', 'feed_types', 'feed_plans', 'feed_stock_txns'];

type Statement = { sql: string; params: unknown[] };
type Scalar = string | number | boolean | null;

class SqliteRepository {
  private feed: { key: string; done: Promise<void> } | null = null;

  async list<K extends SqliteTableName>(name: K): Promise<Tables[K][]> {
    if (name === 'feed_stock_txns') await this.catchUpFeed();
    return this.rows(name);
  }

  /** Takes each past day's feed out of stock. Runs once a day, and again after feed changes. */
  private catchUpFeed(): Promise<void> {
    const today = todayLocal();
    const key = `${currentFarmId()}:${today}`;
    if (this.feed?.key === key) return this.feed.done;
    const done = this.addMissingFeedUse(today).catch(err => {
      this.feed = null;
      throw err;
    });
    this.feed = { key, done };
    return done;
  }

  /** Call after rows changed outside commit(), such as after a sync. */
  resetFeedCatchUp(): void {
    this.feed = null;
  }

  private async addMissingFeedUse(today: string): Promise<void> {
    const farmId = currentFarmId();
    const [types, txns, plans, animals] = await Promise.all([
      this.rows('feed_types'),
      this.rows('feed_stock_txns'),
      this.rows('feed_plans'),
      this.rows('animals'),
    ]);
    const table = tableOf('feed_stock_txns');
    const statements = feedCatchUp(types, txns, plans, animals, today).flatMap(c =>
      c.kind === 'insert'
        ? [
            db
              .insert(table)
              .values({
                ...c.row,
                farm_id: farmId,
                // As old as the day itself, so a correction made on any phone always wins.
                created_at: `${String(c.row.date)}T00:00:00.000Z`,
                updated_at: `${String(c.row.date)}T00:00:00.000Z`,
                deleted_at: null,
              } as never)
              // Already there, for example synced from another phone: keep that one.
              .onConflictDoNothing()
              .toSQL(),
          ]
        : [],
    );
    if (statements.length) await this.run(statements);
  }

  private async rows<K extends SqliteTableName>(name: K): Promise<Tables[K][]> {
    const table = tableOf(name);
    const rows = await db
      .select()
      .from(table)
      .where(and(eq(table.farm_id, currentFarmId()), isNull(table.deleted_at)));
    return rows as unknown as Tables[K][];
  }

  /** Rows as they are now, to put back on undo. */
  private async snapshot(name: SqliteTableName, ids: string[]): Promise<Map<string, BaseRow>> {
    if (!ids.length) return new Map();
    const table = tableOf(name);
    const rows = (await db.select().from(table).where(inArray(table.id, ids))) as BaseRow[];
    return new Map(rows.map(r => [r.id, r]));
  }

  /**
   * Builds the SQL for each change; checks every update target exists before writing.
   * An insert with an id that is already there (deliveries use one id per customer, day and
   * session) replaces that row, also when it was deleted.
   */
  private async plan(changes: Change[]) {
    const now = nowIso();
    const farmId = currentFarmId();
    const before = new Map<string, BaseRow>();
    for (const name of new Set(changes.map(c => c.table as SqliteTableName))) {
      const ids = changes.flatMap(c =>
        c.table !== name ? [] : c.kind === 'update' ? [c.id] : c.row.id ? [c.row.id] : [],
      );
      for (const [id, row] of await this.snapshot(name, ids)) before.set(`${name}:${id}`, row);
    }

    const done: { table: SqliteTableName; id: string; before: BaseRow | null }[] = [];
    const statements: Statement[] = changes.map(c => {
      const name = c.table as SqliteTableName;
      const table = tableOf(name);
      if (c.kind === 'insert') {
        const id = c.row.id ?? newId();
        const existing = before.get(`${name}:${id}`);
        done.push({ table: name, id, before: existing ?? null });
        if (existing) {
          return db
            .update(table)
            .set({
              ...c.row,
              updated_at: laterThan(existing.updated_at),
              deleted_at: null,
            } as never)
            .where(eq(table.id, id))
            .toSQL();
        }
        return db
          .insert(table)
          .values({
            ...c.row,
            id,
            farm_id: farmId,
            created_at: now,
            updated_at: now,
            deleted_at: null,
          } as never)
          .toSQL();
      }
      const old = before.get(`${name}:${c.id}`);
      if (!old) throw new Error(`No row ${c.id} in ${name}`);
      done.push({ table: name, id: c.id, before: old });
      return db
        .update(table)
        .set({ ...c.patch, updated_at: laterThan(old.updated_at) } as never)
        .where(eq(table.id, c.id))
        .toSQL();
    });
    return { statements, done };
  }

  private async run(statements: Statement[]): Promise<void> {
    await getRawDb().transaction(async tx => {
      for (const s of statements) await tx.execute(s.sql, s.params as Scalar[]);
    });
  }

  async commit(changes: Change[]): Promise<Undo> {
    if (!changes.length) return async () => {};
    const { statements, done } = await this.plan(changes);
    await this.run(statements);
    const feedChanged = changes.some(c => FEED_TABLES.includes(c.table));
    if (feedChanged) this.resetFeedCatchUp();

    return async () => {
      const current = new Map<string, BaseRow>();
      for (const name of new Set(done.map(d => d.table))) {
        const ids = done.flatMap(d => (d.table === name ? [d.id] : []));
        for (const [id, row] of await this.snapshot(name, ids)) current.set(`${name}:${id}`, row);
      }
      // Put rows back as they were, newest change first. Undo is itself a change, so it
      // gets a new updated_at and syncs like any other edit.
      const undo = [...done].reverse().map(({ table: name, id, before }) => {
        const table = tableOf(name);
        const now = laterThan(current.get(`${name}:${id}`)?.updated_at);
        const patch = before
          ? { ...before, updated_at: now }
          : { deleted_at: now, updated_at: now };
        return db
          .update(table)
          .set(patch as never)
          .where(eq(table.id, id))
          .toSQL();
      });
      await this.run(undo);
      if (feedChanged) this.resetFeedCatchUp();
    };
  }

  /** Rows of this farm the server does not have yet. */
  async pendingCount(): Promise<number> {
    await this.catchUpFeed();
    const res = await getRawDb().execute('SELECT COUNT(*) AS n FROM outbox WHERE farm_id = ?', [
      currentFarmId(),
    ]);
    return Number(res.rows[0]?.n ?? 0);
  }
}

export const sqliteRepository = new SqliteRepository();
