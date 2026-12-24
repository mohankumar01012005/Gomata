/**
 * Offline sync.
 *
 * POST /sync/push   { changes: { [table]: Row[] } }
 *   Upserts rows. Last-write-wins on `updated_at`: an incoming row only replaces the stored
 *   one if it is newer. Soft deletes travel as rows with `deleted_at` set.
 *
 * GET  /sync/pull?farm_id=<uuid>&cursor=<number>
 *   Returns the rows of that farm the server received after `cursor`. Every write gets the next
 *   number from `sync_seq`, so it does not matter how old an entry is or what the clock of the
 *   phone says. The phone stores the returned `cursor` for next time.
 *
 * Pushes to one farm take turns (a lock), and a pull waits for a push that is under way. So a
 * lower number can never appear after a higher one was handed out.
 */
import { and, asc, getTableColumns, gt, eq, lte, sql } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { nextSeq, syncTables, type SyncTableName } from '../db/schema.js';
import { farmIdsOf } from '../farm.js';
import { refreshFarm } from '../mandi/listings.js';

const MAX_ROWS_PER_TABLE = 500;
const PULL_LIMIT_PER_TABLE = 1000;

type Row = Record<string, unknown>;

const RowSchema = z
  .object({
    id: z.uuid(),
    farm_id: z.uuid(),
    updated_at: z.union([z.string(), z.number()]),
  })
  .loose();

const PushBody = z.object({
  changes: z.record(z.string(), z.array(RowSchema).max(MAX_ROWS_PER_TABLE)),
});

const PullQuery = z.object({
  farm_id: z.uuid(),
  cursor: z.coerce.number().int().min(0).default(0),
});

type SyncTable = PgTable & { id: PgColumn; farm_id: PgColumn; updated_at: PgColumn; seq: PgColumn };
type Query = Parameters<Db['batch']>[0][number];
const tables = () => Object.entries(syncTables) as [SyncTableName, SyncTable][];

/** Runs all queries in one transaction and one trip to the database. */
const together = (db: Db, queries: Query[]) =>
  db.batch(queries as unknown as Parameters<Db['batch']>[0]) as unknown as Promise<unknown[]>;

/** Keep only known columns and turn ISO strings into Dates for timestamp columns. */
function toDbRow(table: PgTable, row: Row): Row {
  const cols = getTableColumns(table) as Record<string, PgColumn>;
  const out: Row = {};
  for (const [key, col] of Object.entries(cols)) {
    if (!(key in row) || key === 'seq') continue; // only the server gives numbers
    const value = row[key];
    out[key] = col.columnType === 'PgTimestamp' && value != null ? new Date(value as string | number) : value;
  }
  // A phone whose clock runs ahead must not win over everybody else for days.
  const now = new Date();
  if ((out.updated_at as Date) > now) out.updated_at = now;
  return out;
}

function upsert(db: Db, table: SyncTable, rows: Row[]) {
  const cols = getTableColumns(table) as Record<string, PgColumn>;
  const set = Object.fromEntries(
    Object.entries(cols)
      .filter(([key]) => key !== 'id' && key !== 'seq')
      .map(([key, col]) => [key, sql.raw(`excluded."${col.name}"`)]),
  );
  return db
    .insert(table)
    .values(rows as never)
    .onConflictDoUpdate({
      target: table.id,
      set: { ...set, seq: nextSeq } as never,
      // only newer versions win, and a row can never move to another farm
      setWhere: sql`${table.updated_at} < excluded.updated_at and ${table.farm_id} = excluded.farm_id`,
    });
}

export const syncRoutes: FastifyPluginAsync = async app => {
  app.addHook('onRequest', app.authenticate);

  app.post('/push', async (req, reply) => {
    const parsed = PushBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_body', issues: parsed.error.issues });

    const db = app.requireDb();
    const farmIds = new Set(await farmIdsOf(db, req.user.sub));
    const applied: Partial<Record<SyncTableName, number>> = {};
    const rejected: { table: string; id: string; reason: string }[] = [];
    const save = (table: SyncTable, rows: Row[]) =>
      together(db, [
        ...[...new Set(rows.map(r => r.farm_id as string))]
          .sort()
          .map(id => db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${id}, 0))`)),
        upsert(db, table, rows),
      ] as Query[]);

    for (const name of Object.keys(parsed.data.changes)) {
      if (!(name in syncTables)) rejected.push({ table: name, id: '*', reason: 'unknown_table' });
    }

    // Iterate in syncTables order so parents are written before children.
    for (const [name, table] of tables()) {
      const incoming = parsed.data.changes[name];
      if (!incoming?.length) continue;

      const rows: Row[] = [];
      for (const row of incoming) {
        if (farmIds.has(row.farm_id)) rows.push(toDbRow(table, row));
        else rejected.push({ table: name, id: row.id, reason: 'farm_forbidden' });
      }
      if (!rows.length) continue;

      try {
        await save(table, rows);
        applied[name] = rows.length;
      } catch (err) {
        req.log.error({ err, table: name }, 'sync push failed for table');
        // One bad row must not hold back the others: try them one by one.
        for (const row of rows) {
          try {
            await save(table, [row]);
            applied[name] = (applied[name] ?? 0) + 1;
          } catch {
            rejected.push({ table: name, id: String(row.id), reason: 'db_error' });
          }
        }
      }
    }

    // New records can give a listing its tick back or take it away, and a sold animal is no
    // longer for sale. The records are saved either way.
    if (applied.animals || applied.milk_entries || applied.health_events || applied.breeding_events) {
      await refreshFarm(db, [...farmIds]).catch(err => req.log.error({ err }, 'listing refresh failed'));
    }
    return { ok: rejected.length === 0, applied, rejected };
  });

  app.get('/pull', async (req, reply) => {
    const q = PullQuery.safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: 'invalid_request' });
    const { farm_id, cursor } = q.data;

    const db = app.requireDb();
    if (!(await farmIdsOf(db, req.user.sub)).includes(farm_id)) {
      return reply.code(403).send({ error: 'farm_forbidden' });
    }
    // Wait for a push that is under way. After that, everything up to `top` is there to read.
    const [, last] = await together(db, [
      db.execute(sql`select pg_advisory_xact_lock_shared(hashtextextended(${farm_id}, 0))`),
      db.execute(sql`select last_value from sync_seq`),
    ] as unknown as Query[]);
    const top = Number((last as { rows: { last_value: string | number }[] }).rows[0]?.last_value ?? 0);

    const all = tables();
    const results = (await together(
      db,
      all.map(([, t]) =>
        db
          .select()
          .from(t)
          .where(and(eq(t.farm_id, farm_id), gt(t.seq, cursor), lte(t.seq, top)))
          .orderBy(asc(t.seq))
          .limit(PULL_LIMIT_PER_TABLE),
      ) as unknown as Query[],
    )) as Row[][];

    const changes: Partial<Record<SyncTableName, Row[]>> = {};
    // When a table has more than fits, continue from the lowest "last row" that was sent.
    let next = Math.max(top, cursor);
    let has_more = false;
    all.forEach(([name], i) => {
      const rows = results[i] ?? [];
      if (rows.length === PULL_LIMIT_PER_TABLE) {
        has_more = true;
        next = Math.min(next, rows.at(-1)!.seq as number);
      }
      if (rows.length) changes[name] = rows.map(({ seq: _seq, ...row }) => row);
    });
    return { changes, cursor: next, has_more };
  });
};
