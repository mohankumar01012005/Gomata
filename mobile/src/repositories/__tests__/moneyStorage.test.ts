/// <reference types="node" />
/** Money and udhaar against a real SQLite database (Node's own), built from our migrations. */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { totals, buildLedger, udhaarByPerson } from '@/utils/money';
import { insert, remove, update } from '../types';

const mockDb = new DatabaseSync(':memory:');
const mockSession = { farm: { id: 'farm-1' }, user: null };

jest.mock('@op-engineering/op-sqlite', () => {
  const run = (sql: string, params: SQLInputValue[] = []) => {
    const rows = mockDb.prepare(sql).all(...params) as Record<string, unknown>[];
    return { rows, rawRows: rows.map(r => Object.values(r)) };
  };
  const conn = {
    execute: async (sql: string, params?: SQLInputValue[]) => run(sql, params),
    executeRaw: async (sql: string, params?: SQLInputValue[]) => run(sql, params),
    executeSync: () => {},
    transaction: async (fn: (tx: unknown) => Promise<void>) => {
      mockDb.exec('BEGIN');
      try {
        await fn(conn);
        mockDb.exec('COMMIT');
      } catch (err) {
        mockDb.exec('ROLLBACK');
        throw err;
      }
    },
  };
  return { open: () => conn };
});
jest.mock('@/store/appStore', () => ({ getAppState: () => mockSession }));
jest.mock('@/sync/syncService', () => ({ KEY_LAST_PUSHED: 'sync.last_pushed_at' }));

// Imported after the mocks above.
const { sqliteRepository: repo } =
  require('../sqliteRepository') as typeof import('../sqliteRepository');

const income = {
  type: 'income' as const,
  category: 'dung',
  amount: 500.5,
  date: '2026-12-20',
  animal_id: null,
  note: 'Two trolleys',
};
const loan = {
  person_name: 'Mahesh',
  phone: null,
  direction: 'given' as const,
  amount: 2000,
  settled: false,
  date: '2026-12-01',
  note: 'For seeds',
};

beforeAll(() => {
  const dir = join(__dirname, '../../db/migrations');
  for (const f of readdirSync(dir)
    .filter(n => n.endsWith('.sql'))
    .sort()) {
    mockDb.exec(readFileSync(join(dir, f), 'utf8'));
  }
});
beforeEach(() => {
  mockSession.farm.id = 'farm-1';
  mockDb.exec('DELETE FROM transactions; DELETE FROM udhaar;');
});

describe('money in SQLite', () => {
  it('saves, edits, deletes and undoes an entry', async () => {
    await repo.commit([insert('transactions', { id: 't1', ...income })]);
    expect(await repo.list('transactions')).toMatchObject([{ id: 't1', ...income }]);

    const undoEdit = await repo.commit([update('transactions', 't1', { amount: 700 })]);
    expect((await repo.list('transactions'))[0]?.amount).toBe(700);
    await undoEdit();
    expect((await repo.list('transactions'))[0]?.amount).toBe(500.5);

    const undoDelete = await repo.commit([remove('transactions', 't1')]);
    expect(await repo.list('transactions')).toEqual([]);
    await undoDelete();
    expect(await repo.list('transactions')).toHaveLength(1);
  });

  it('adds milk income by itself, next to typed entries', async () => {
    await repo.commit([
      insert('transactions', income),
      insert('transactions', { ...income, type: 'expense', category: 'labour', amount: 300 }),
      insert('milk_entries', {
        animal_id: null,
        date: '2026-12-20',
        session: 'morning',
        litres: 10,
        fat: null,
        snf: null,
        rate: 40,
        destination: 'dairy',
      }),
    ]);
    const items = buildLedger(
      {
        transactions: await repo.list('transactions'),
        milk: await repo.list('milk_entries'),
        customers: [],
        deliveries: [],
        feedTxns: [],
        health: [],
      },
      '2026-12-01',
      '2026-12-31',
    );
    expect(totals(items)).toEqual({ income: 900.5, expense: 300, profit: 600.5 });
    expect(items.find(i => i.auto)).toMatchObject({ category: 'milk', amount: 400 });
  });

  it('keeps the date and note of udhaar, and undoes "settle all" together', async () => {
    await repo.commit([
      insert('udhaar', { id: 'u1', ...loan }),
      insert('udhaar', {
        id: 'u2',
        ...loan,
        person_name: 'mahesh ',
        direction: 'taken',
        amount: 500,
      }),
    ]);
    expect((await repo.list('udhaar')).find(u => u.id === 'u1')).toMatchObject(loan);
    const net = async () => udhaarByPerson(await repo.list('udhaar')).map(p => p.net);
    expect(await net()).toEqual([1500]);

    const undo = await repo.commit([
      update('udhaar', 'u1', { settled: true }),
      update('udhaar', 'u2', { settled: true }),
    ]);
    expect(await net()).toEqual([0]);
    await undo();
    expect(await net()).toEqual([1500]);
  });

  it('saves nothing when one change of a save fails', async () => {
    await expect(
      repo.commit([
        insert('transactions', income),
        insert('udhaar', { ...loan, amount: null as unknown as number }),
      ]),
    ).rejects.toThrow();
    expect(await repo.list('transactions')).toEqual([]);
  });

  it('never shows the money of another farm', async () => {
    await repo.commit([insert('transactions', income), insert('udhaar', loan)]);
    mockSession.farm.id = 'farm-2';
    expect(await repo.list('transactions')).toEqual([]);
    expect(await repo.list('udhaar')).toEqual([]);
  });
});
