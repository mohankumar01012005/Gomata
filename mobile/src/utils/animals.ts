import type {
  Animal,
  BreedingEvent,
  BreedingType,
  FeedPlan,
  FeedType,
  HealthEvent,
  MilkEntry,
  ReminderType,
  Species,
  Transaction,
} from '@/repositories/types';
import { addDays, daysBetween } from './date';
import { feedCostOfAnimal } from './feed';

export { isActive } from './feed';

export const sumLitres = (entries: readonly { litres: number }[]): number =>
  entries.reduce((n, e) => n + e.litres, 0);

export const between = <T extends { date: string }>(rows: T[], from: string, to: string): T[] =>
  rows.filter(r => r.date >= from && r.date <= to);

/** Litres for each day from `from` to `to`. */
export function dailyLitres(entries: MilkEntry[], from: string, to: string) {
  const byDay = new Map<string, number>();
  for (const e of entries) byDay.set(e.date, (byDay.get(e.date) ?? 0) + e.litres);
  const days: { date: string; litres: number }[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push({ date: d, litres: byDay.get(d) ?? 0 });
  return days;
}

/** Average per day, counting only days that have a record. */
export function averageLitres(entries: MilkEntry[], from: string, to: string): number {
  const days = dailyLitres(entries, from, to).filter(d => d.litres > 0);
  return days.length ? sumLitres(days) / days.length : 0;
}

const DROP_PERCENT = 20;

/**
 * Percent fall of the last 3 full days against the 7 days before them, or null when it is
 * under 20% or there are too few records. Today is left out because it is not finished.
 */
export function milkDrop(entries: MilkEntry[], animalId: string, today: string): number | null {
  const mine = entries.filter(e => e.animal_id === animalId);
  const recent = dailyLitres(mine, addDays(today, -3), addDays(today, -1)).filter(
    d => d.litres > 0,
  );
  const before = dailyLitres(mine, addDays(today, -10), addDays(today, -4)).filter(
    d => d.litres > 0,
  );
  if (recent.length < 3 || before.length < 4) return null;
  const was = sumLitres(before) / before.length;
  const percent = Math.round((1 - sumLitres(recent) / recent.length / was) * 100);
  return percent >= DROP_PERCENT ? percent : null;
}

// ---- Breeding -------------------------------------------------------------------------

export const GESTATION_DAYS: Record<Species, number> = {
  cow: 283,
  buffalo: 310,
  goat: 150,
  sheep: 150,
};

/** Reminders that follow from a breeding event. */
export function breedingReminders(
  species: Species,
  type: BreedingType,
  date: string,
  result: string | null,
): { type: ReminderType; due: string }[] {
  if (type === 'heat') return [{ type: 'heat_check', due: addDays(date, 21) }];
  if (type === 'ai') {
    return [
      { type: 'heat_check', due: addDays(date, 21) },
      { type: 'pregnancy_check', due: addDays(date, 60) },
      { type: 'calving', due: addDays(date, GESTATION_DAYS[species]) },
    ];
  }
  if (type === 'pd' && result === 'not_pregnant')
    return [{ type: 'heat_check', due: addDays(date, 21) }];
  return [];
}

/** Expected calving, from the last AI after which no calving or failed check was recorded. */
export function expectedCalving(animal: Animal, events: BreedingEvent[]): string | null {
  const latest = events
    .filter(e => e.animal_id === animal.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  for (const e of latest) {
    if (e.type === 'calving' || (e.type === 'pd' && e.result === 'not_pregnant')) return null;
    if (e.type === 'ai') return addDays(e.date, GESTATION_DAYS[animal.species]);
  }
  return null;
}

// ---- Verified listing -----------------------------------------------------------------

export const TRACK_DAYS = 30;
export const MISSED_ALLOWED = 2;

export interface Eligibility {
  /** Days with a milk record inside the last 30 days. */
  days: number;
  missed: number;
  average: number;
  trackedSince: string | null;
  milkOk: boolean;
  vaccineOk: boolean;
  breedingOk: boolean;
  /** All records are there. A milking video is still needed when posting. */
  ready: boolean;
}

export function eligibility(
  animalId: string,
  milk: MilkEntry[],
  health: HealthEvent[],
  breeding: BreedingEvent[],
  today: string,
): Eligibility {
  const mine = milk.filter(e => e.animal_id === animalId);
  const trackedSince = mine.map(e => e.date).sort()[0] ?? null;
  // The 30 days that end yesterday: today's milk may not be entered yet.
  const to = addDays(today, -1);
  const windowStart = addDays(today, -TRACK_DAYS);
  const from = trackedSince && trackedSince > windowStart ? trackedSince : windowStart;
  const window = trackedSince && from <= to ? dailyLitres(mine, from, to) : [];
  const days = window.filter(d => d.litres > 0).length;
  const missed = window.length - days;
  const milkOk = window.length >= TRACK_DAYS && missed <= MISSED_ALLOWED;
  const vaccineOk = health.some(h => h.animal_id === animalId && h.type === 'vaccination');
  const breedingOk = breeding.some(b => b.animal_id === animalId);
  return {
    days,
    missed,
    average: averageLitres(mine, from, to),
    trackedSince,
    milkOk,
    vaccineOk,
    breedingOk,
    ready: milkOk && vaccineOk && breedingOk,
  };
}

// ---- Profit of one animal -------------------------------------------------------------

export interface AnimalMoney {
  milk: number;
  otherIncome: number;
  feed: number;
  vet: number;
  otherExpense: number;
  profit: number;
}

/** Milk value minus feed, vet and other linked costs between two dates. */
export function animalMoney(
  animal: Animal,
  from: string,
  to: string,
  data: {
    milk: MilkEntry[];
    health: HealthEvent[];
    transactions: Transaction[];
    feedTypes: FeedType[];
    feedPlans: FeedPlan[];
    defaultRate: number;
  },
): AnimalMoney {
  const milk = between(data.milk, from, to)
    .filter(e => e.animal_id === animal.id && e.destination !== 'home')
    .reduce((n, e) => n + e.litres * (e.rate ?? data.defaultRate), 0);
  const linked = between(data.transactions, from, to).filter(t => t.animal_id === animal.id);
  const total = (type: Transaction['type']) =>
    linked.filter(t => t.type === type).reduce((n, t) => n + t.amount, 0);
  const vet = between(data.health, from, to)
    .filter(h => h.animal_id === animal.id)
    .reduce((n, h) => n + (h.cost ?? 0), 0);
  const feed =
    feedCostOfAnimal(animal, data.feedTypes, data.feedPlans) * (daysBetween(from, to) + 1);
  const otherIncome = total('income');
  const otherExpense = total('expense');
  return {
    milk,
    otherIncome,
    feed,
    vet,
    otherExpense,
    profit: milk + otherIncome - feed - vet - otherExpense,
  };
}
