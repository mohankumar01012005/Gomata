/** Sync against a real Postgres (PGlite, in memory), built from our migrations. */
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import type { Db } from '../src/db/client.js';
import * as schema from '../src/db/schema.js';
import { loadEnv } from '../src/env.js';

const env = loadEnv({ NODE_ENV: 'test', JWT_SECRET: 'test-secret-test-secret-test-secret-1234' });
const pg = new PGlite();
const db = drizzle(pg, { schema });
let app: Awaited<ReturnType<typeof buildApp>>;

async function newFarm(name: string) {
  const user = randomUUID();
  const farm = randomUUID();
  await db.insert(schema.users).values({ id: user, name });
  await db.insert(schema.farms).values({ id: farm, farm_id: farm, name, owner_id: user });
  await db.insert(schema.farmMembers).values({ id: randomUUID(), farm_id: farm, user_id: user, role: 'owner' });
  return { farm, headers: { authorization: `Bearer ${app.jwt.sign({ sub: user } as never)}` } };
}
type Farm = Awaited<ReturnType<typeof newFarm>>;
const push = (f: Farm, changes: Record<string, unknown[]>) =>
  app.inject({ method: 'POST', url: '/sync/push', headers: f.headers, payload: { changes } });
const pull = async (f: Farm) =>
  (await app.inject({ method: 'GET', url: '/sync/pull', headers: f.headers })).json().changes;

/** A row the way the phone sends it. */
const row = (f: Farm, values: Record<string, unknown>, updated_at = '2026-12-20T10:00:00.000Z') => ({
  id: randomUUID(),
  farm_id: f.farm,
  created_at: '2026-12-20T10:00:00.000Z',
  updated_at,
  deleted_at: null,
  ...values,
});
const customer = (f: Farm, more = {}) =>
  row(f, {
    name: 'Sunita',
    phone: null,
    default_litres: 1.5,
    rate: 60,
    advance_balance: 0,
    sessions: ['morning', 'evening'],
    sort_order: 2,
    ...more,
  });

beforeAll(async () => {
  await migrate(db, { migrationsFolder: './drizzle' });
  app = await buildApp({ env, db: db as unknown as Db, logger: false });
  await app.ready();
}, 60_000);
afterAll(async () => {
  await app?.close();
  await pg.close();
});

describe('milk customer billing through sync', () => {
  it('stores and returns every billing table', async () => {
    const f = await newFarm('A');
    const c = customer(f);
    const res = await push(f, {
      // Children first on purpose: the server must put parents in first.
      bills: [row(f, { customer_id: c.id, period_start: '2026-12-01', period_end: '2026-12-31', total: 210, paid: 100, status: 'partial' })],
      customer_payments: [row(f, { customer_id: c.id, amount: 100, method: 'upi', date: '2026-12-20' })],
      milk_deliveries: [row(f, { customer_id: c.id, date: '2026-12-01', session: 'morning', litres: 1.5, rate: 60, skipped: false })],
      milk_customers: [c],
      dairy_payments: [row(f, { buyer: 'dairy', period_start: '2026-12-01', period_end: '2026-12-10', expected: 3800, received: 3650.5 })],
      reminders: [row(f, { type: 'payment', ref_id: c.id, due_date: '2026-12-25', done: false, label: 'Milk' })],
    });
    expect(res.json()).toMatchObject({ ok: true, rejected: [] });

    const got = await pull(f);
    expect(got.milk_customers[0]).toMatchObject({ sessions: ['morning', 'evening'], sort_order: 2, default_litres: '1.50' });
    expect(got.customer_payments[0]).toMatchObject({ amount: '100.00', method: 'upi', date: '2026-12-20' });
    expect(got.bills[0]).toMatchObject({ status: 'partial', paid: '100.00' });
    expect(got.dairy_payments[0]).toMatchObject({ buyer: 'dairy', received: '3650.50' });
    expect(got.reminders[0]).toMatchObject({ label: 'Milk' });
    expect(got.milk_deliveries).toHaveLength(1);
  });

  it('keeps one row when two phones mark the same delivery, and the newer change wins', async () => {
    const f = await newFarm('B');
    const c = customer(f);
    const delivery = (litres: number, at: string) => ({
      ...row(f, { customer_id: c.id, date: '2026-12-01', session: 'morning', litres, rate: 60, skipped: false }, at),
      id: 'a7d1c5de-52a7-5d8f-8a35-0c1d2e9b7f44',
    });
    await push(f, { milk_customers: [c], milk_deliveries: [delivery(2, '2026-12-01T07:00:00.000Z')] });
    await push(f, { milk_deliveries: [delivery(3, '2026-12-01T08:00:00.000Z')] });
    await push(f, { milk_deliveries: [delivery(9, '2026-12-01T06:00:00.000Z')] }); // old, arrives late
    const got = await pull(f);
    expect(got.milk_deliveries).toHaveLength(1);
    expect(got.milk_deliveries[0].litres).toBe('3.00');
  });

  it('sends deleted payments to the other phone', async () => {
    const f = await newFarm('C');
    const c = customer(f);
    const p = row(f, { customer_id: c.id, amount: 500, method: 'cash', date: '2026-12-20' });
    await push(f, { milk_customers: [c], customer_payments: [p] });
    const at = '2026-12-21T10:00:00.000Z';
    await push(f, { customer_payments: [{ ...p, updated_at: at, deleted_at: at }] });
    expect((await pull(f)).customer_payments[0].deleted_at).toBe(at);
  });

  it('never shows or changes the customers of another farm', async () => {
    const mine = await newFarm('D');
    const other = await newFarm('E');
    const c = customer(mine);
    await push(mine, { milk_customers: [c] });
    const res = await push(other, { milk_customers: [{ ...c, name: 'Stolen', updated_at: '2026-12-30T10:00:00.000Z' }] });
    expect(res.json().rejected[0]).toMatchObject({ reason: 'farm_forbidden' });
    expect((await pull(other)).milk_customers).toBeUndefined();
    expect((await pull(mine)).milk_customers[0].name).toBe('Sunita');
  });

  it('refuses a payment method it does not know, without losing the other tables', async () => {
    const f = await newFarm('F');
    const c = customer(f);
    const res = await push(f, {
      milk_customers: [c],
      customer_payments: [row(f, { customer_id: c.id, amount: 5, method: 'cheque', date: '2026-12-20' })],
    });
    expect(res.json().rejected[0]).toMatchObject({ table: 'customer_payments', reason: 'db_error' });
    expect((await pull(f)).milk_customers).toHaveLength(1);
  });
});
