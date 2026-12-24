/** Sync against a real Postgres (PGlite, in memory), built from our migrations. */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as schema from '../src/db/schema.js';
import { testServer } from './testServer.js';

const { db, pg, start, newFarm } = testServer();
let app: Awaited<ReturnType<typeof start>>;
type Farm = Awaited<ReturnType<typeof newFarm>>;
const push = (f: Farm, changes: Record<string, unknown[]>) =>
  app.inject({ method: 'POST', url: '/sync/push', headers: f.headers, payload: { changes } });
const pullFrom = async (f: Farm, cursor = 0) =>
  (await app.inject({ method: 'GET', url: `/sync/pull?farm_id=${f.farm}&cursor=${cursor}`, headers: f.headers })).json();
const pull = async (f: Farm) => (await pullFrom(f)).changes;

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
  app = await start();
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

describe('breeding and health through sync', () => {
  const animal = (f: Farm, more = {}) =>
    row(f, { species: 'cow', name: 'Gauri', status: 'milking', mother_id: null, ...more });

  it('stores a calving with its new calf, even when the calf comes first', async () => {
    const f = await newFarm('G');
    const mother = animal(f);
    const calf = animal(f, { name: 'Moti', status: 'calf', mother_id: mother.id, birth_date: '2026-12-20' });
    const res = await push(f, {
      animals: [calf, mother],
      breeding_events: [row(f, { animal_id: mother.id, type: 'calving', date: '2026-12-20', result: null })],
      health_events: [
        row(f, { animal_id: calf.id, type: 'vaccination', name: 'FMD', date: '2026-12-20', next_due_date: '2027-01-17', cost: null }),
      ],
      reminders: [row(f, { type: 'vaccination', ref_id: calf.id, due_date: '2027-01-17', done: false, label: 'FMD' })],
    });
    expect(res.json()).toMatchObject({ ok: true, rejected: [] });
    const got = await pull(f);
    expect(got.animals.find((a: { name: string }) => a.name === 'Moti')).toMatchObject({
      mother_id: mother.id,
      birth_date: '2026-12-20',
    });
    expect(got.breeding_events[0]).toMatchObject({ type: 'calving', date: '2026-12-20' });
    expect(got.health_events[0]).toMatchObject({ name: 'FMD', next_due_date: '2027-01-17' });
  });

  it('keeps one reminder when two phones make the same one', async () => {
    const f = await newFarm('H');
    const a = animal(f);
    const id = '5d1f0a77-3c2b-5e44-9a10-6b7c8d9e0f11';
    const reminder = (at: string, done: boolean) => ({
      ...row(f, { type: 'heat_check', ref_id: a.id, due_date: '2027-01-10', done, label: null }, at),
      id,
    });
    await push(f, { animals: [a], reminders: [reminder('2026-12-20T10:00:00.000Z', false)] });
    await push(f, { reminders: [reminder('2026-12-21T10:00:00.000Z', true)] });
    const got = await pull(f);
    expect(got.reminders).toHaveLength(1);
    expect(got.reminders[0].done).toBe(true);
  });
});

describe('nothing gets lost between two phones', () => {
  const animal = (f: Farm, name: string, at?: string) => row(f, { species: 'cow', name, status: 'milking' }, at);
  const names = (r: { changes: { animals?: { name: string }[] } }) => (r.changes.animals ?? []).map(a => a.name);

  it('delivers an entry that was made offline and sent days later', async () => {
    const f = await newFarm('Late');
    await push(f, { animals: [animal(f, 'New', '2026-12-23T10:00:00.000Z')] });
    const first = await pullFrom(f); // the second phone is up to date now
    await push(f, { animals: [animal(f, 'Old entry', '2026-12-10T10:00:00.000Z')] });
    const second = await pullFrom(f, first.cursor);
    expect(names(second)).toEqual(['Old entry']);
    expect(names(await pullFrom(f, second.cursor))).toEqual([]);
  });

  it('sends a changed row again, but not when an older version arrives', async () => {
    const f = await newFarm('Change');
    const a = animal(f, 'A', '2026-12-20T10:00:00.000Z');
    await push(f, { animals: [a] });
    const { cursor } = await pullFrom(f);
    await push(f, { animals: [{ ...a, name: 'older', updated_at: '2026-12-19T10:00:00.000Z' }] });
    expect(names(await pullFrom(f, cursor))).toEqual([]);
    await push(f, { animals: [{ ...a, name: 'newer', updated_at: '2026-12-21T10:00:00.000Z' }] });
    expect(names(await pullFrom(f, cursor))).toEqual(['newer']);
  });

  it('does not let a phone with a wrong clock win for ever', async () => {
    const f = await newFarm('Clock');
    const a = animal(f, 'from 2030', '2030-01-01T00:00:00.000Z');
    await push(f, { animals: [a] });
    const [stored] = (await pull(f)).animals;
    expect(new Date(stored.updated_at).getTime()).toBeLessThanOrEqual(Date.now());
    await push(f, { animals: [{ ...a, name: 'fixed', updated_at: new Date(Date.now() + 5).toISOString() }] });
    await new Promise(r => setTimeout(r, 10));
    await push(f, { animals: [{ ...a, name: 'fixed', updated_at: new Date().toISOString() }] });
    expect(names(await pullFrom(f))).toEqual(['fixed']);
  });

  it('pages through a big farm without missing or repeating for ever', async () => {
    const f = await newFarm('Big');
    for (let n = 0; n < 5; n++) {
      await push(f, { animals: Array.from({ length: 450 }, (_, i) => animal(f, `${n}-${i}`)) });
    }
    const got = new Set<string>();
    let cursor = 0;
    let pages = 0;
    for (let more = true; more; pages++) {
      const r = await pullFrom(f, cursor);
      names(r).forEach(n => got.add(n));
      expect(r.cursor).toBeGreaterThan(cursor);
      ({ cursor } = r);
      more = r.has_more;
    }
    expect(got.size).toBe(2250);
    expect(pages).toBe(3);
  });

  it('keeps the good rows when one row in the same table is bad', async () => {
    const f = await newFarm('Bad');
    const bad = { ...animal(f, 'bad'), species: 'dragon' };
    const res = await push(f, { animals: [animal(f, 'good 1'), bad, animal(f, 'good 2')] });
    expect(res.json()).toMatchObject({ applied: { animals: 2 }, rejected: [{ id: bad.id, reason: 'db_error' }] });
    expect(names(await pullFrom(f))).toEqual(['good 1', 'good 2']);
  });

  it('refuses to read another farm', async () => {
    const f = await newFarm('Mine');
    const other = await newFarm('Other');
    const res = await app.inject({ method: 'GET', url: `/sync/pull?farm_id=${other.farm}`, headers: f.headers });
    expect(res.statusCode).toBe(403);
  });
});
