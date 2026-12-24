import type { Animal } from '@/repositories/types';
import { farmLitres, farmProfit, feedEaten, type FarmData } from '../profit';

const base = { farm_id: 'f', created_at: '', updated_at: '', deleted_at: null };
const FROM = '2026-12-01';
const TO = '2026-12-31';
const D = '2026-12-10';
let n = 0;
const row = <T>(values: object) => ({ ...base, id: `r${++n}`, date: D, ...values } as unknown as T);
const cow = (id: string, status: Animal['status'] = 'milking') =>
  row<Animal>({ id, status, species: 'cow' });
const milk = (animal_id: string | null, litres: number, destination = 'dairy', rate = 40) =>
  row<FarmData['milk'][number]>({ animal_id, litres, destination, rate });
const farm = (part: Partial<FarmData>): FarmData => ({
  animals: [],
  milk: [],
  health: [],
  transactions: [],
  customers: [],
  deliveries: [],
  feedTypes: [],
  feedPlans: [],
  feedTxns: [],
  ...part,
});
const straw = row<FarmData['feedTypes'][number]>({ id: 'straw', price_per_unit: 10 });
const feed = (type: string, qty: number, amount: number | null = null, date = D) =>
  row<FarmData['feedTxns'][number]>({ feed_type_id: 'straw', type, qty, amount, date });

describe('cost per litre', () => {
  it('counts the feed eaten, not a big purchase', () => {
    const p = farmProfit(
      farm({
        animals: [cow('a')],
        milk: [milk('a', 100)],
        feedTypes: [straw],
        feedTxns: [feed('purchase', 1000, 10000), feed('consume', 50)],
        transactions: [row({ type: 'expense', category: 'labour', amount: 300, animal_id: null })],
      }),
      FROM,
      TO,
    );
    expect(p.costPerLitre).toBe(8); // (50 x 10 + 300) / 100, not 103
    expect(p.earnPerLitre).toBe(40);
    expect(p.total.expense).toBe(10300); // the money list still shows what was really paid
  });
  it('uses the purchase when nobody tracks how much is eaten', () => {
    expect(feedEaten([straw], [feed('purchase', 10, 90)], FROM, TO)).toBe(90);
    expect(feedEaten([straw], [feed('consume', 5, null, '2026-11-30')], FROM, TO)).toBe(0);
  });
  it('has no value without milk, instead of dividing by zero', () => {
    const p = farmProfit(farm({ animals: [cow('a')] }), FROM, TO);
    expect(p).toMatchObject({ costPerLitre: null, earnPerLitre: null });
    expect(p.animals[0]?.costPerLitre).toBeNull();
  });
  it('does not count customer milk twice when it is in both lists', () => {
    const given = [row<FarmData['deliveries'][number]>({ litres: 6, skipped: false })];
    expect(farmLitres([milk('a', 10), milk('a', 5, 'household')], given, FROM, TO)).toBe(16);
    expect(farmLitres([milk('a', 10), milk('a', 2, 'home')], given, FROM, TO)).toBe(18);
    expect(farmLitres([], [row({ litres: 3, skipped: true })], FROM, TO)).toBe(0);
  });
});

describe('profit per animal', () => {
  it('takes feed, vet and other costs from milk, best animal first', () => {
    const p = farmProfit(
      farm({
        animals: [cow('bad'), cow('good')],
        milk: [milk('good', 20), milk('bad', 5), milk('good', 2, 'home')],
        health: [row({ animal_id: 'bad', cost: 500 })],
        transactions: [
          row({ type: 'expense', category: 'medicine', amount: 100, animal_id: 'good' }),
        ],
      }),
      FROM,
      TO,
    );
    expect(p.animals.map(a => [a.animal.id, a.profit])).toEqual([
      ['good', 700],
      ['bad', -300],
    ]);
    expect(p.animals[1]?.costPerLitre).toBe(100);
  });
  it('adds up to the farm profit, with the rest shown apart', () => {
    const p = farmProfit(
      farm({
        animals: [cow('a')],
        milk: [milk('a', 10), milk(null, 30)],
        transactions: [row({ type: 'expense', category: 'labour', amount: 250, animal_id: null })],
      }),
      FROM,
      TO,
    );
    expect(p.rest).toBe(950); // can milk 1200 - labour 250
    expect(p.rest + (p.animals[0]?.profit ?? 0)).toBe(p.total.profit);
  });
  it('does not call an animal loss-making when its milk went into the can', () => {
    const p = farmProfit(
      farm({ animals: [cow('a'), cow('b', 'dry')], milk: [milk(null, 30)] }),
      FROM,
      TO,
    );
    expect(p.canLitres).toBe(30);
    expect(p.animals.map(a => a.milkUnknown)).toEqual([true, false]);
  });
  it('values customer milk at the price customers pay', () => {
    const p = farmProfit(
      farm({
        animals: [cow('a')],
        milk: [milk('a', 10, 'household', 38)],
        customers: [row({ id: 'c', rate: 60 })],
        deliveries: [row({ customer_id: 'c', litres: 10, rate: null, skipped: false })],
      }),
      FROM,
      TO,
    );
    expect(p.animals[0]?.milk).toBe(600);
    expect(p.rest).toBe(0);
  });
  it('keeps an animal sold this month, and hides one sold long ago', () => {
    const p = farmProfit(
      farm({
        animals: [cow('now', 'sold'), cow('old', 'sold')],
        transactions: [
          row({ type: 'income', category: 'animal_sale', amount: 50000, animal_id: 'now' }),
        ],
      }),
      FROM,
      TO,
    );
    expect(p.animals.map(a => a.animal.id)).toEqual(['now']);
  });
});
