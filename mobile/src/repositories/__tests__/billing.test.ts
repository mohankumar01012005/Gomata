/** Milk customers from first delivery to paid bill, on a real SQLite database. */
import { migrations, testDb } from '@/testing/nodeSqlite';
import { deliveryId } from '@/utils/id';
import { billFor, billState, buildLedger, outdatedBills, totals } from '@/utils/money';
import { insert, remove, update, type Customer } from '../types';

const mockSession = { farm: { id: 'farm-1' }, user: null };
jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
jest.mock('@/store/appStore', () => ({ getAppState: () => mockSession }));
jest.mock('@/sync/syncService', () => ({ KEY_LAST_PUSHED: 'sync.last_pushed_at' }));

const { sqliteRepository: repo } =
  require('../sqliteRepository') as typeof import('../sqliteRepository');

const FROM = '2026-12-01';
const TO = '2026-12-31';
const deliver = (date: string, litres: number, session: 'morning' | 'evening' = 'morning') =>
  insert('milk_deliveries', {
    id: deliveryId('sunita', date, session),
    customer_id: 'sunita',
    date,
    session,
    litres,
    rate: 60,
    skipped: litres === 0,
  });
const pay = (id: string, amount: number) =>
  insert('customer_payments', {
    id,
    customer_id: 'sunita',
    amount,
    method: 'upi',
    date: '2026-12-20',
  });
const sunita = async () => (await repo.list('milk_customers'))[0] as Customer;
const bill = async () =>
  billFor(
    await sunita(),
    await repo.list('milk_deliveries'),
    await repo.list('customer_payments'),
    FROM,
    TO,
  );

beforeAll(async () => {
  const [first, second, ...rest] = migrations();
  testDb.exec(first as string);
  testDb.exec(second as string);
  // A customer saved by the version before this one.
  testDb.exec(`INSERT INTO milk_customers (id, farm_id, created_at, updated_at, name)
    VALUES ('old', 'farm-old', '2026-01-01', '2026-01-01', 'Verma ji')`);
  rest.forEach(sql => testDb.exec(sql));
});
beforeEach(async () => {
  mockSession.farm.id = 'farm-1';
  testDb.exec(`DELETE FROM milk_customers WHERE id <> 'old'; DELETE FROM milk_deliveries;
    DELETE FROM customer_payments; DELETE FROM bills; DELETE FROM dairy_payments;`);
  await repo.commit([
    insert('milk_customers', {
      id: 'sunita',
      name: 'Sunita',
      phone: '+919812045671',
      default_litres: 2,
      rate: 60,
      advance_balance: 0,
      sessions: ['morning', 'evening'],
      sort_order: 3,
    }),
  ]);
});

describe('milk customers in SQLite', () => {
  it('keeps the sessions and order of a customer', async () => {
    expect(await sunita()).toMatchObject({ sessions: ['morning', 'evening'], sort_order: 3 });
  });

  it('gives customers from the older app version a usual time', async () => {
    mockSession.farm.id = 'farm-old';
    expect(await sunita()).toMatchObject({ name: 'Verma ji', sessions: ['morning'] });
  });

  it('never bills one delivery twice, however often it is ticked', async () => {
    await repo.commit([deliver('2026-12-01', 2)]);
    await repo.commit([deliver('2026-12-01', 2)]); // second tap, or a second phone
    expect((await bill()).amount).toBe(120);

    const id = deliveryId('sunita', '2026-12-01', 'morning');
    await repo.commit([remove('milk_deliveries', id)]);
    expect((await bill()).amount).toBe(0);
    const undo = await repo.commit([deliver('2026-12-01', 3)]); // ticked again after unticking
    expect((await bill()).amount).toBe(180);
    await undo();
    expect((await bill()).amount).toBe(0);
  });

  it('goes from deliveries to a part-paid and then a paid bill', async () => {
    await repo.commit([
      deliver('2026-12-01', 2),
      deliver('2026-12-01', 1.5, 'evening'),
      deliver('2026-12-02', 0),
    ]);
    const summary = await bill();
    expect(summary).toMatchObject({ litres: 3.5, amount: 210, balance: 210 });
    await repo.commit([
      insert('bills', {
        id: 'b1',
        customer_id: 'sunita',
        period_start: FROM,
        period_end: TO,
        ...billState(summary),
      }),
    ]);
    const settle = async () => {
      const stale = outdatedBills(
        await sunita(),
        await repo.list('bills'),
        await repo.list('milk_deliveries'),
        await repo.list('customer_payments'),
      );
      await repo.commit(stale.map(b => update('bills', b.id, b.state)));
      return (await repo.list('bills'))[0];
    };
    expect(await settle()).toMatchObject({ total: 210, paid: 0, status: 'sent' });
    await repo.commit([pay('p1', 100)]);
    expect(await settle()).toMatchObject({ paid: 100, status: 'partial' });
    await repo.commit([pay('p2', 150)]);
    expect(await settle()).toMatchObject({ paid: 250, status: 'paid' });
    expect((await bill()).balance).toBe(-40); // paid too much: kept as advance
    await repo.commit([remove('customer_payments', 'p2')]);
    expect(await settle()).toMatchObject({ paid: 100, status: 'partial' });
  });

  it('counts delivered milk once as income, and payments not again', async () => {
    await repo.commit([deliver('2026-12-01', 2), pay('p1', 120)]);
    const items = buildLedger(
      {
        transactions: [],
        milk: [],
        customers: await repo.list('milk_customers'),
        deliveries: await repo.list('milk_deliveries'),
        feedTxns: [],
        health: [],
      },
      FROM,
      TO,
    );
    expect(totals(items)).toEqual({ income: 120, expense: 0, profit: 120 });
  });

  it('saves dairy checks and payment reminders', async () => {
    await repo.commit([
      insert('dairy_payments', {
        buyer: 'dairy',
        period_start: FROM,
        period_end: '2026-12-10',
        expected: 3800,
        received: 3650.5,
      }),
      insert('reminders', {
        type: 'payment',
        ref_id: 'sunita',
        due_date: '2026-12-25',
        done: false,
        label: null,
      }),
    ]);
    expect((await repo.list('dairy_payments'))[0]).toMatchObject({ received: 3650.5 });
    expect((await repo.list('reminders'))[0]).toMatchObject({ type: 'payment', done: false });
  });
});
