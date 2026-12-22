/**
 * Offline sync skeleton.
 *
 * POST /sync/push   { changes: { [table]: Row[] } }
 *   Upserts rows. Last-write-wins on `updated_at`: an incoming row only replaces the stored
 *   one if it is newer. Soft deletes travel as rows with `deleted_at` set.
 *
 * GET  /sync/pull?since=<ISO | epoch ms>
 *   Returns rows per table with `updated_at > since`, for every farm the user belongs to.
 *   The client stores `server_time` and sends it as `since` next time.
 *
 * TODO (later phases): server-assigned change sequence to avoid client clock skew,
 * per-table paging cursors, and field-level conflict handling.
 */
import { and, asc, eq, getTableColumns, gt, inArray, isNull, sql } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { farmMembers, syncTables, type SyncTableName } from '../db/schema.js';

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

const PullQuery = z.object({ since: z.string().optional() });

export function parseSince(since: string | undefined): Date | null {
  if (!since) return new Date(0);
  const d = /^\d+$/.test(since) ? new Date(Number(since)) : new Date(since);
  return Number.isNaN(d.getTime()) ? null : d;
}

async function userFarmIds(db: Db, userId: string): Promise<string[]> {
  const rows = await db
    .select({ farm_id: farmMembers.farm_id })
    .from(farmMembers)
    .where(and(eq(farmMembers.user_id, userId), isNull(farmMembers.deleted_at)));
  return rows.map(r => r.farm_id);
}

/** Keep only known columns and turn ISO strings into Dates for timestamp columns. */
function toDbRow(table: PgTable, row: Row): Row {
  const cols = getTableColumns(table) as Record<string, PgColumn>;
  const out: Row = {};
  for (const [key, col] of Object.entries(cols)) {
    if (!(key in row)) continue;
    const value = row[key];
    out[key] = col.columnType === 'PgTimestamp' && value != null ? new Date(value as string | number) : value;
  }
  return out;
}

export const syncRoutes: FastifyPluginAsync = async app => {
  app.addHook('onRequest', app.authenticate);

  app.post('/push', async (req, reply) => {
    const parsed = PushBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_body', issues: parsed.error.issues });

    const db = app.requireDb();
    const farmIds = new Set(await userFarmIds(db, req.user.sub));
    const applied: Partial<Record<SyncTableName, number>> = {};
    const rejected: { table: string; id: string; reason: string }[] = [];

    for (const name of Object.keys(parsed.data.changes)) {
      if (!(name in syncTables)) rejected.push({ table: name, id: '*', reason: 'unknown_table' });
    }

    // Iterate in syncTables order so parents are written before children.
    for (const [name, table] of Object.entries(syncTables) as [SyncTableName, PgTable][]) {
      const incoming = parsed.data.changes[name];
      if (!incoming?.length) continue;

      const rows: Row[] = [];
      for (const row of incoming) {
        if (!farmIds.has(row.farm_id)) {
          rejected.push({ table: name, id: row.id, reason: 'farm_forbidden' });
          continue;
        }
        rows.push(toDbRow(table, row));
      }
      if (!rows.length) continue;

      const cols = getTableColumns(table) as Record<string, PgColumn>;
      const set = Object.fromEntries(
        Object.entries(cols)
          .filter(([key]) => key !== 'id')
          .map(([key, col]) => [key, sql.raw(`excluded."${col.name}"`)]),
      );
      const t = table as PgTable & { updated_at: PgColumn; farm_id: PgColumn; id: PgColumn };

      try {
        await db
          .insert(table)
          .values(rows as never)
          .onConflictDoUpdate({
            target: t.id,
            set,
            // only newer versions win, and a row can never move to another farm
            setWhere: sql`${t.updated_at} < excluded.updated_at and ${t.farm_id} = excluded.farm_id`,
          });
        applied[name] = rows.length;
      } catch (err) {
        req.log.error({ err, table: name }, 'sync push failed for table');
        for (const r of rows) rejected.push({ table: name, id: String(r.id), reason: 'db_error' });
      }
    }

    return { ok: rejected.length === 0, applied, rejected, server_time: new Date().toISOString() };
  });

  app.get('/pull', async (req, reply) => {
    const q = PullQuery.safeParse(req.query);
    const since = parseSince(q.success ? q.data.since : undefined);
    if (!since) return reply.code(400).send({ error: 'invalid_since' });

    const db = app.requireDb();
    // Taken before reading so nothing written during the pull is skipped next time.
    const serverTime = new Date().toISOString();
    const farmIds = await userFarmIds(db, req.user.sub);

    const changes: Partial<Record<SyncTableName, Row[]>> = {};
    // If any table hit the limit, the next `since` must be the oldest "last row" we sent,
    // otherwise the client would skip rows it never received.
    let cursor: Date | null = null;
    if (farmIds.length) {
      for (const [name, table] of Object.entries(syncTables) as [SyncTableName, PgTable][]) {
        const t = table as PgTable & { updated_at: PgColumn; farm_id: PgColumn };
        const rows = (await db
          .select()
          .from(table)
          .where(and(inArray(t.farm_id, farmIds), gt(t.updated_at, since)))
          .orderBy(asc(t.updated_at))
          .limit(PULL_LIMIT_PER_TABLE)) as Row[];
        if (rows.length) changes[name] = rows;
        const last = rows.at(-1)?.updated_at;
        if (rows.length === PULL_LIMIT_PER_TABLE && last instanceof Date && (!cursor || last < cursor)) {
          cursor = last;
        }
      }
    }

    return {
      changes,
      server_time: cursor ? cursor.toISOString() : serverTime,
      has_more: cursor !== null,
    };
  });
};
