import { buildSeed } from '@/testing/sampleFarm';
import type {
  Animal,
  Customer,
  Delivery,
  FeedPlan,
  FeedTxn,
  MilkEntry,
  Payment,
} from '@/repositories/types';
import { eligibility, milkDrop } from '../animals';
import { breedingPlan } from '../breeding';
import { addDays, addMonths, daysBetween, today } from '../date';
import { dailyNeed, feedCatchUp, feedCostOfAnimal, feedForecast, stockOf } from '../feed';
import { groupIndian, inr } from '../format';
import { billFor, buildLedger, customerDues, monthRange, totals, udhaarByPerson } from '../money';
import { pressKey } from '../numberInput';

const base = { farm_id: 'f', created_at: '', updated_at: '', deleted_at: null };
const NOW = '2026-12-21';

describe('formats', () => {
  it('groups rupees the Indian way', () => {
    expect(inr(125000)).toBe('₹1,25,000');
    expect(inr(12345678)).toBe('₹1,23,45,678');
    expect(inr(999)).toBe('₹999');
    expect(inr(-2500)).toBe('-₹2,500');
    expect(groupIndian(1234.5)).toBe('1,234.5');
  });
  it('counts days and months across year ends', () => {
    expect(addDays('2026-12-21', 12)).toBe('2027-01-02');
    expect(daysBetween('2026-12-21', '2027-01-02')).toBe(12);
    expect(addMonths('2026-01', -1)).toBe('2025-12');
  });
});

describe('number pad', () => {
  const type = (keys: string, options = {}) =>
    [...keys].reduce((v, k) => pressKey(v, (k === '<' ? 'del' : k) as '1', options), '');
  it('keeps the value a valid number', () => {
    expect(type('12.5', { decimal: true })).toBe('12.5');
    expect(type('1.2.3', { decimal: true })).toBe('1.23');
    expect(type('.5', { decimal: true })).toBe('0.5');
    expect(type('05')).toBe('5');
    expect(type('12<3')).toBe('13');
    expect(type('012345', { maxLength: 6, keepZeros: true })).toBe('012345');
  });
});

describe('feed', () => {
  const animal = (id: string, status: Animal['status']) =>
    ({ ...base, id, status, species: 'cow' } as Animal);
  const plan = (p: Partial<FeedPlan>) =>
    ({ ...base, id: 'p', feed_type_id: 'd', ...p } as FeedPlan);
  const txn = (type: FeedTxn['type'], qty: number, date: string) =>
    ({ ...base, id: date + type, feed_type_id: 'd', type, qty, date } as FeedTxn);
  const herd = [
    animal('a', 'milking'),
    animal('b', 'milking'),
    animal('c', 'dry'),
    animal('x', 'sold'),
  ];
  const plans = [
    plan({ group_status: 'milking', animal_id: null, qty_per_day: 4 }),
    plan({ group_status: null, animal_id: 'b', qty_per_day: 6 }),
  ];

  it('uses the group plan unless the animal has its own', () => {
    expect(dailyNeed('d', plans, herd)).toBe(10);
  });
  it('forecasts days left and warns when low', () => {
    expect(feedForecast(400, 30, NOW)).toMatchObject({
      daysLeft: 13,
      runsOut: '2027-01-03',
      level: 'ok',
    });
    expect(feedForecast(100, 20, NOW).level).toBe('low');
    expect(feedForecast(40, 20, NOW).level).toBe('critical');
    expect(feedForecast(40, 0, NOW).daysLeft).toBeNull();
  });
  it('adds one use row for each missing day, once', () => {
    const type = { ...base, id: 'd', name: 'Dhaana', unit: 'kg', price_per_unit: 28 };
    const txns = [txn('purchase', 100, '2026-12-17'), txn('consume', 10, '2026-12-18')];
    const added = feedCatchUp([type], txns, plans, herd, NOW);
    expect(added.map(c => c.kind === 'insert' && c.row.date)).toEqual([
      '2026-12-19',
      '2026-12-20',
      NOW,
    ]);
    expect(
      stockOf('d', [...txns, ...added.map(c => (c.kind === 'insert' ? c.row : {}) as FeedTxn)]),
    ).toBe(60);
  });
});

describe('feed that runs out or starts late', () => {
  const cow = (id: string) => ({ ...base, id, status: 'milking', species: 'cow' } as Animal);
  const type = { ...base, id: 'd', name: 'Dhaana', unit: 'kg', price_per_unit: 20 };
  const txn = (kind: FeedTxn['type'], qty: number, date: string) =>
    ({ ...base, id: date + kind, feed_type_id: 'd', type: kind, qty, date } as FeedTxn);
  const plan = (created_at: string, animal_id: string | null = null, qty_per_day = 10) =>
    ({
      ...base,
      id: `p${animal_id}`,
      created_at,
      feed_type_id: 'd',
      animal_id,
      group_status: animal_id ? null : 'milking',
      qty_per_day,
    } as FeedPlan);
  const rows = (txns: FeedTxn[], plans: FeedPlan[], herd = [cow('a')]) =>
    feedCatchUp([type], txns, plans, herd, NOW).map(
      c => (c.kind === 'insert' ? c.row : {}) as unknown as FeedTxn,
    );

  it('stops at zero, so a new bag is not eaten by old days', () => {
    const old = [txn('purchase', 25, '2026-12-10')];
    const used = rows(old, [plan('')]);
    expect(used.map(r => [r.date, r.qty])).toEqual([
      ['2026-12-10', 10],
      ['2026-12-11', 10],
      ['2026-12-12', 5],
    ]);
    const bought = [...old, ...used, txn('purchase', 50, NOW)];
    expect(stockOf('d', bought)).toBe(50);
    const next = rows(bought, [plan('')]);
    expect(next.map(r => [r.date, r.qty])).toEqual([[NOW, 10]]);
  });
  it('counts a correction above the stock as empty, not as a debt', () => {
    const txns = [txn('purchase', 10, '2026-12-19'), txn('consume', 30, '2026-12-19')];
    expect(stockOf('d', [...txns, txn('purchase', 50, NOW)])).toBe(50);
  });
  it('uses nothing before the day the plan was made', () => {
    const used = rows([txn('adjust', 100, '2026-12-01')], [plan('2026-12-20T06:00:00.000Z')]);
    expect(used.map(r => r.date)).toEqual(['2026-12-20', NOW]);
  });
  it('gives the same rows the same ids on every phone', () => {
    const make = () => rows([txn('purchase', 100, '2026-12-19')], [plan('')]).map(r => r.id);
    expect(make()).toEqual(make());
    expect(new Set(make()).size).toBe(3);
    expect(make()[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5/);
  });
  it('charges an animal only its share of what was used', () => {
    const data = {
      feedTypes: [type],
      feedPlans: [plan(''), plan('', 'b', 30)],
      feedTxns: [txn('consume', 40, '2026-12-20'), txn('consume', 20, NOW)],
      animals: [cow('a'), cow('b')],
    };
    // 60 kg at 20 rupees: one quarter for a, three quarters for b. Not the whole month.
    expect(feedCostOfAnimal(cow('a'), '2026-12-01', NOW, data)).toBe(300);
    expect(feedCostOfAnimal(cow('b'), '2026-12-01', NOW, data)).toBe(900);
  });
});

describe('breeding dates', () => {
  it('plans heat check, pregnancy check and calving', () => {
    const due = (species: Animal['species']) =>
      breedingPlan(species, [{ type: 'ai', date: '2026-01-01', result: null }]).map(r => r.due);
    expect(due('cow')).toEqual(['2026-01-22', '2026-03-02', '2026-10-11']);
    expect(due('buffalo')[2]).toBe('2026-11-07');
  });
});

describe('milk records', () => {
  const milk = (day: number, litres: number, late = 0) =>
    ({
      ...base,
      id: String(day),
      animal_id: 'a',
      date: addDays(NOW, -day),
      created_at: `${addDays(NOW, late - day)}T06:00:00.000Z`,
      litres,
    } as MilkEntry);
  const days = (n: number, skip: number[] = []) =>
    Array.from({ length: n }, (_, i) => i + 1)
      .filter(d => !skip.includes(d))
      .map(d => milk(d, 10));
  const vaccine = [{ animal_id: 'a', type: 'vaccination' }] as never[];
  const bred = [{ animal_id: 'a' }] as never[];

  it('verifies only with 30 days and at most 2 missed', () => {
    expect(eligibility('a', days(30), vaccine, bred, NOW)).toMatchObject({ days: 30, ready: true });
    expect(eligibility('a', days(30, [4, 9]), vaccine, bred, NOW).ready).toBe(true);
    expect(eligibility('a', days(31, [4, 9, 12]), vaccine, bred, NOW).ready).toBe(false);
    expect(eligibility('a', days(18), vaccine, bred, NOW)).toMatchObject({
      days: 18,
      ready: false,
    });
    expect(eligibility('a', days(30), [], bred, NOW).ready).toBe(false);
    expect(eligibility('a', [], [], [], NOW)).toMatchObject({
      days: 0,
      trackedSince: null,
      ready: false,
    });
  });
  it('does not count days that were filled in later than two days', () => {
    const filled = (late: number) => days(30).map((_, i) => milk(i + 1, 10, late));
    expect(eligibility('a', filled(2), vaccine, bred, NOW)).toMatchObject({ late: 0, ready: true });
    expect(eligibility('a', filled(3), vaccine, bred, NOW)).toMatchObject({
      days: 0,
      late: 30,
      ready: false,
    });
    // One late session on a day that was also written in time is fine.
    const both = [...days(30), { ...milk(5, 4, 9), id: 'x' }];
    expect(eligibility('a', both, vaccine, bred, NOW)).toMatchObject({ late: 0, average: 10 });
  });
  it('notices a real fall and ignores small changes', () => {
    const steady = days(10);
    expect(milkDrop(steady, 'a', NOW)).toBeNull();
    expect(
      milkDrop(
        steady.map((e, i) => (i < 3 ? { ...e, litres: 7.5 } : e)),
        'a',
        NOW,
      ),
    ).toBe(25);
  });
});

describe('customer bills', () => {
  const customer = { ...base, id: 'c', name: 'Sunita', rate: 60, advance_balance: 0 } as Customer;
  const give = (date: string, litres: number, skipped = false) =>
    ({ ...base, id: date, customer_id: 'c', date, litres, rate: 60, skipped } as Delivery);
  const pay = (date: string, amount: number) =>
    ({ ...base, id: date, customer_id: 'c', date, amount } as Payment);
  const deliveries = [
    give('2026-11-10', 2),
    give('2026-12-01', 2),
    give('2026-12-02', 0, true),
    give('2026-12-03', 1.5),
  ];

  it('adds litres, skips no-milk days and carries old dues', () => {
    const bill = billFor(
      customer,
      deliveries,
      [pay('2026-12-05', 100)],
      '2026-12-01',
      '2026-12-31',
    );
    expect(bill).toMatchObject({
      litres: 3.5,
      amount: 210,
      previous: 120,
      paid: 100,
      balance: 230,
    });
    expect(bill.days.map(d => d.skipped)).toEqual([false, true, false]);
  });
  it('only earlier months are overdue', () => {
    expect(customerDues(customer, deliveries, [], NOW)).toEqual({ balance: 330, overdue: 120 });
    expect(customerDues(customer, deliveries, [pay('2026-12-05', 120)], NOW).overdue).toBe(0);
    expect(customerDues(customer, deliveries, [pay('2026-12-05', 500)], NOW).balance).toBe(-170);
  });
});

describe('sample farm', () => {
  const d = buildSeed();
  const now = today();
  it('shows the situations the screens need', () => {
    expect(milkDrop(d.milk_entries, 'gauri', now)).toBeGreaterThanOrEqual(20);
    expect(
      eligibility('lakshmi', d.milk_entries, d.health_events, d.breeding_events, now).ready,
    ).toBe(true);
    expect(
      eligibility('radha', d.milk_entries, d.health_events, d.breeding_events, now).ready,
    ).toBe(false);
    expect(udhaarByPerson(d.udhaar).find(p => p.name === 'Balwinder')?.net).toBe(800);
  });
  it('counts each sale once in the ledger', () => {
    const { from, to } = monthRange(now.slice(0, 7), now);
    const items = buildLedger(
      {
        transactions: d.transactions,
        milk: d.milk_entries,
        customers: d.milk_customers,
        deliveries: d.milk_deliveries,
        feedTxns: d.feed_stock_txns,
        health: d.health_events,
      },
      from,
      to,
    );
    expect(new Set(items.map(i => i.id)).size).toBe(items.length);
    const t = totals(items);
    expect(t.profit).toBeCloseTo(t.income - t.expense);
  });
});
