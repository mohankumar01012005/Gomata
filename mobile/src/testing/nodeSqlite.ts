/// <reference types="node" />
/**
 * Test helper: op-sqlite backed by Node's own SQLite, so tests run our real SQL.
 *   jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

export const testDb = new DatabaseSync(':memory:');

const run = (sql: string, params: SQLInputValue[] = []) => {
  const rows = testDb.prepare(sql).all(...params) as Record<string, unknown>[];
  return { rows, rawRows: rows.map(r => Object.values(r)) };
};
const conn = {
  execute: async (sql: string, params?: SQLInputValue[]) => run(sql, params),
  executeRaw: async (sql: string, params?: SQLInputValue[]) => run(sql, params),
  executeSync: (sql: string, params?: SQLInputValue[]) => run(sql, params),
  transaction: async (fn: (tx: unknown) => Promise<void>) => {
    testDb.exec('BEGIN');
    try {
      await fn(conn);
      testDb.exec('COMMIT');
    } catch (err) {
      testDb.exec('ROLLBACK');
      throw err;
    }
  },
};
export const opSqlite = { open: () => conn };

/** The SQL of our migrations, oldest first. */
export const migrations = (): string[] => {
  const dir = join(__dirname, '../db/migrations');
  return readdirSync(dir)
    .filter(f => f.endsWith('.sql'))
    .sort()
    .map(f => readFileSync(join(dir, f), 'utf8'));
};
