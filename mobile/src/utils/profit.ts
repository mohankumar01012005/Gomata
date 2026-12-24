import type {
  Animal,
  Customer,
  Delivery,
  FeedPlan,
  FeedTxn,
  FeedType,
  HealthEvent,
  MilkEntry,
  Transaction,
} from '@/repositories/types';
import { animalMoney, between, isActive, sumLitres, type AnimalMoney } from './animals';
import { buildLedger, byCategory, DEFAULT_MILK_RATE, deliveryAmount, totals } from './money';

export interface FarmData {
  animals: Animal[];
  milk: MilkEntry[];
  health: HealthEvent[];
  transactions: Transaction[];
  customers: Customer[];
  deliveries: Delivery[];
  feedTypes: FeedType[];
  feedPlans: FeedPlan[];
  feedTxns: FeedTxn[];
}

/**
 * All milk of a period. Milk given to customers may be in the diary, in the delivery list, or
 * in both, so the larger of the two counts and nothing is counted twice.
 */
export function farmLitres(
  milk: MilkEntry[],
  deliveries: Delivery[],
  from: string,
  to: string,
): number {
  const diary = between(milk, from, to);
  const household = sumLitres(diary.filter(e => e.destination === 'household'));
  const delivered = sumLitres(between(deliveries, from, to).filter(d => !d.skipped));
  return sumLitres(diary) - household + Math.max(household, delivered);
}

/**
 * Rupees of feed the animals ate, not what was bought: a big purchase lasts for months. A feed
 * whose use is not tracked counts when it is bought.
 */
export function feedEaten(types: FeedType[], txns: FeedTxn[], from: string, to: string): number {
  const rows = between(txns, from, to);
  return types.reduce((sum, f) => {
    const mine = rows.filter(t => t.feed_type_id === f.id);
    const used = mine.filter(t => t.type === 'consume').reduce((n, t) => n + t.qty, 0);
    if (used && f.price_per_unit) return sum + used * f.price_per_unit;
    return sum + mine.filter(t => t.type === 'purchase').reduce((n, t) => n + (t.amount ?? 0), 0);
  }, 0);
}

/** Average price the milk customers pay, or null when nothing was delivered. */
function customerRate(data: FarmData, from: string, to: string): number | null {
  const rates = new Map(data.customers.map(c => [c.id, c.rate ?? 0]));
  const rows = between(data.deliveries, from, to).filter(d => !d.skipped);
  const litres = sumLitres(rows);
  const amount = rows.reduce((n, d) => n + deliveryAmount(d, rates.get(d.customer_id) ?? 0), 0);
  return litres && amount ? amount / litres : null;
}

export interface AnimalProfit extends AnimalMoney {
  animal: Animal;
  /** Milking, but all its milk was written as one can, so its milk value is not known. */
  milkUnknown: boolean;
  /** What a litre of its milk cost, or null without milk. */
  costPerLitre: number | null;
}

export interface FarmProfit {
  /** Best animal first. */
  animals: AnimalProfit[];
  /** Same total as the Money tab. */
  total: ReturnType<typeof totals>;
  /** The part of the total that belongs to no single animal, such as labour or can milk. */
  rest: number;
  canLitres: number;
  litres: number;
  costPerLitre: number | null;
  earnPerLitre: number | null;
}

export function farmProfit(data: FarmData, from: string, to: string): FarmProfit {
  const items = buildLedger(data, from, to);
  const total = totals(items);
  const canLitres = sumLitres(between(data.milk, from, to).filter(e => !e.animal_id));
  const householdRate = customerRate(data, from, to);
  const animals = data.animals
    .map(animal => {
      const money = animalMoney(animal, from, to, {
        ...data,
        defaultRate: DEFAULT_MILK_RATE,
        householdRate,
      });
      const cost = money.feed + money.vet + money.otherExpense;
      return {
        ...money,
        animal,
        milkUnknown: !money.litres && canLitres > 0 && animal.status === 'milking',
        costPerLitre: money.litres ? cost / money.litres : null,
      };
    })
    .filter(a => isActive(a.animal) || a.milk || a.otherIncome || a.vet || a.otherExpense)
    .sort((a, b) => b.profit - a.profit);

  const litres = farmLitres(data.milk, data.deliveries, from, to);
  const feedBought = items
    .filter(i => i.auto && i.category === 'feed')
    .reduce((n, i) => n + i.amount, 0);
  const running = total.expense - feedBought + feedEaten(data.feedTypes, data.feedTxns, from, to);
  const milkIncome = byCategory(items, 'income').find(c => c.category === 'milk')?.amount ?? 0;
  return {
    animals,
    total,
    rest: total.profit - animals.reduce((n, a) => n + a.profit, 0),
    canLitres,
    litres,
    costPerLitre: litres ? running / litres : null,
    earnPerLitre: litres ? milkIncome / litres : null,
  };
}
