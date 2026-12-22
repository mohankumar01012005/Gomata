/**
 * On-device database: op-sqlite (JSI, New Architecture) + Drizzle ORM.
 *
 * Drizzle 0.45's built-in `drizzle-orm/op-sqlite` driver targets the old op-sqlite API
 * (executeAsync / executeRawAsync, which op-sqlite >= 15 removed), so we connect Drizzle
 * through its generic `sqlite-proxy` driver instead: a thin, fully typed adapter.
 */
import { open, type DB } from '@op-engineering/op-sqlite';
import { drizzle, type SqliteRemoteDatabase } from 'drizzle-orm/sqlite-proxy';
import * as schema from './schema';

export const DB_NAME = 'gomata.db';

let raw: DB | null = null;

export function getRawDb(): DB {
  if (!raw) {
    raw = open({ name: DB_NAME });
    raw.executeSync('PRAGMA journal_mode = WAL');
  }
  return raw;
}

type Scalar = string | number | boolean | null | ArrayBuffer;

export const db: SqliteRemoteDatabase<typeof schema> = drizzle(
  async (sql, params, method) => {
    const conn = getRawDb();
    const args = params as Scalar[];
    if (method === 'run') {
      await conn.execute(sql, args);
      return { rows: [] };
    }
    // Drizzle's proxy expects positional rows: arrays of column values.
    const { rawRows } = await conn.executeRaw(sql, args);
    // For 'get' Drizzle wants a single row (or undefined), otherwise all rows.
    return { rows: method === 'get' ? (rawRows[0] as unknown as unknown[]) : rawRows };
  },
  { schema },
);

export type AppDb = typeof db;
