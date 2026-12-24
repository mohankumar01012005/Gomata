import {
  insert,
  type Animal,
  type Change,
  type FeedPlan,
  type FeedTxn,
  type FeedType,
} from '@/repositories/types';
import { addDays } from './date';
import { feedUseId, todayLocal } from './id';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Still on the farm (not sold or dead). */
export const isActive = (a: Animal): boolean => a.status !== 'sold' && a.status !== 'dead';

export type StockLevel = 'ok' | 'low' | 'critical';
export const LOW_DAYS = 7;
export const CRITICAL_DAYS = 3;

/** Amount per day for one feed. An animal's own plan replaces the plan of its group. */
export function dailyNeed(feedId: string, plans: FeedPlan[], animals: Animal[]): number {
  const mine = plans.filter(p => p.feed_type_id === feedId);
  const need = animals.filter(isActive).reduce((sum, a) => {
    const plan =
      mine.find(p => p.animal_id === a.id) ??
      mine.find(p => !p.animal_id && p.group_status === a.status);
    return sum + (plan?.qty_per_day ?? 0);
  }, 0);
  return round2(need);
}

/**
 * Purchases add, daily use takes away, adjustments go either way. Counted day by day, never
 * below zero: feed that ran out last week must not eat into a bag bought today.
 */
export function stockOf(feedId: string, txns: FeedTxn[]): number {
  const byDay = new Map<string, number>();
  for (const t of txns) {
    if (t.feed_type_id !== feedId) continue;
    byDay.set(t.date, (byDay.get(t.date) ?? 0) + (t.type === 'consume' ? -t.qty : t.qty));
  }
  return [...byDay.keys()]
    .sort()
    .reduce((stock, day) => Math.max(0, round2(stock + (byDay.get(day) ?? 0))), 0);
}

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

/**
 * Feed cost of one animal in a period: its share of what the herd really used on each day.
 * Days before a feed was tracked cost nothing, and corrected days count as corrected.
 */
export function feedCostOfAnimal(
  animal: Animal,
  from: string,
  to: string,
  data: { feedTypes: FeedType[]; feedPlans: FeedPlan[]; feedTxns: FeedTxn[]; animals: Animal[] },
): number {
  return data.feedTypes.reduce((sum, f) => {
    const herd = dailyNeed(f.id, data.feedPlans, data.animals);
    if (!herd || !f.price_per_unit) return sum;
    const used = data.feedTxns
      .filter(
        t => t.feed_type_id === f.id && t.type === 'consume' && t.date >= from && t.date <= to,
      )
      .reduce((n, t) => n + t.qty, 0);
    return sum + used * f.price_per_unit * (dailyNeed(f.id, data.feedPlans, [animal]) / herd);
  }, 0);
}

const MAX_CATCH_UP_DAYS = 60;

/**
 * One "used" row per feed for each day since the last one, up to and including today.
 * - Starts on the day the plan was made, not before.
 * - Never uses more than there was in stock on that day.
 * - Ids are made from the feed and the date, so two phones on one farm add the same row.
 */
export function feedCatchUp(
  types: FeedType[],
  txns: FeedTxn[],
  plans: FeedPlan[],
  animals: Animal[],
  today: string,
): Change[] {
  return types.flatMap(f => {
    const need = dailyNeed(f.id, plans, animals);
    const mine = txns.filter(t => t.feed_type_id === f.id);
    if (!need || !mine.length) return [];
    const last = mine
      .filter(t => t.type === 'consume')
      .map(t => t.date)
      .sort()
      .at(-1);
    const planned = plans
      .filter(p => p.feed_type_id === f.id && p.created_at)
      .map(p => todayLocal(new Date(p.created_at)))
      .sort()[0];
    const starts = [
      last ? addDays(last, 1) : (mine.map(t => t.date).sort()[0] as string),
      addDays(today, -MAX_CATCH_UP_DAYS),
      planned ?? '',
    ];
    const rows = [...mine];
    const changes: Change[] = [];
    for (let day = starts.sort().at(-1) as string; day <= today; day = addDays(day, 1)) {
      const left = stockOf(
        f.id,
        rows.filter(t => t.date <= day),
      );
      const qty = Math.min(need, left);
      if (qty <= 0) continue;
      const row = { id: feedUseId(f.id, day), ...consumeRow(f.id, qty, day) };
      rows.push(row as FeedTxn);
      changes.push(insert('feed_stock_txns', row));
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
