import {
  insert,
  type Animal,
  type Change,
  type FeedPlan,
  type FeedTxn,
  type FeedType,
} from '@/repositories/types';
import { addDays } from './date';

/** Still on the farm (not sold or dead). */
export const isActive = (a: Animal): boolean => a.status !== 'sold' && a.status !== 'dead';

export type StockLevel = 'ok' | 'low' | 'critical';
export const LOW_DAYS = 7;
export const CRITICAL_DAYS = 3;

/** Kilos per day for one feed. An animal's own plan replaces the plan of its group. */
export function dailyNeed(feedId: string, plans: FeedPlan[], animals: Animal[]): number {
  const mine = plans.filter(p => p.feed_type_id === feedId);
  return animals.filter(isActive).reduce((sum, a) => {
    const plan =
      mine.find(p => p.animal_id === a.id) ??
      mine.find(p => !p.animal_id && p.group_status === a.status);
    return sum + (plan?.qty_per_day ?? 0);
  }, 0);
}

/** Purchases add, daily use takes away, adjustments go either way. */
export const stockOf = (feedId: string, txns: FeedTxn[]): number =>
  Math.max(
    0,
    txns
      .filter(t => t.feed_type_id === feedId)
      .reduce((sum, t) => sum + (t.type === 'consume' ? -t.qty : t.qty), 0),
  );

export interface FeedStatus {
  stock: number;
  perDay: number;
  /** null when nothing is planned for this feed */
  daysLeft: number | null;
  runsOut: string | null;
  level: StockLevel;
}

export function feedForecast(stock: number, perDay: number, today: string): FeedStatus {
  const daysLeft = perDay > 0 ? Math.floor(stock / perDay) : null;
  const level: StockLevel =
    daysLeft === null
      ? 'ok'
      : daysLeft <= CRITICAL_DAYS
      ? 'critical'
      : daysLeft <= LOW_DAYS
      ? 'low'
      : 'ok';
  return {
    stock,
    perDay,
    daysLeft,
    runsOut: daysLeft === null ? null : addDays(today, daysLeft),
    level,
  };
}

export const feedStatus = (
  feedId: string,
  txns: FeedTxn[],
  plans: FeedPlan[],
  animals: Animal[],
  today: string,
): FeedStatus => feedForecast(stockOf(feedId, txns), dailyNeed(feedId, plans, animals), today);

/** Rupees per day for all feeds in the plan. */
export const feedCostPerDay = (types: FeedType[], plans: FeedPlan[], animals: Animal[]): number =>
  types.reduce((sum, f) => sum + dailyNeed(f.id, plans, animals) * (f.price_per_unit ?? 0), 0);

/** Daily feed cost of one animal. */
export const feedCostOfAnimal = (animal: Animal, types: FeedType[], plans: FeedPlan[]): number =>
  feedCostPerDay(types, plans, [animal]);

const MAX_CATCH_UP_DAYS = 60;

/** One "used today" row per feed for each day since the last one, up to and including today. */
export function feedCatchUp(
  types: FeedType[],
  txns: FeedTxn[],
  plans: FeedPlan[],
  animals: Animal[],
  today: string,
): Change[] {
  return types.flatMap(f => {
    const qty = dailyNeed(f.id, plans, animals);
    const mine = txns.filter(t => t.feed_type_id === f.id);
    if (!qty || !mine.length) return [];
    const used = mine.filter(t => t.type === 'consume').map(t => t.date);
    const firstDay = mine.map(t => t.date).sort()[0] as string;
    const last = used.sort().at(-1);
    let day = last ? addDays(last, 1) : firstDay;
    const oldest = addDays(today, -MAX_CATCH_UP_DAYS);
    if (day < oldest) day = oldest;
    const changes: Change[] = [];
    for (; day <= today; day = addDays(day, 1)) {
      changes.push(insert('feed_stock_txns', consumeRow(f.id, qty, day)));
    }
    return changes;
  });
}

export const consumeRow = (feedId: string, qty: number, date: string) => ({
  feed_type_id: feedId,
  type: 'consume' as const,
  qty,
  amount: null,
  date,
  shop_name: null,
  paid: true,
});
