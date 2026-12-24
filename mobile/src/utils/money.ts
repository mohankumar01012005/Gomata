import type {
  Bill,
  Customer,
  Delivery,
  FeedTxn,
  HealthEvent,
  MilkBuyer,
  MilkEntry,
  Payment,
  Transaction,
  Udhaar,
} from '@/repositories/types';
import { between } from './animals';
import { addDays, daysInMonth, monthEnd, monthOf, monthStart } from './date';

/** Used when an entry has no rate of its own. */
export const DEFAULT_MILK_RATE = 38;

export const INCOME_CATEGORIES = [
  'milk',
  'animal_sale',
  'dung',
  'ghee',
  'subsidy',
  'other_income',
] as const;
export const EXPENSE_CATEGORIES = [
  'feed',
  'fodder',
  'vet',
  'ai',
  'medicine',
  'labour',
  'emi',
  'electricity',
  'other_expense',
] as const;
export type Category = (typeof INCOME_CATEGORIES)[number] | (typeof EXPENSE_CATEGORIES)[number];

export interface LedgerItem {
  id: string;
  type: 'income' | 'expense';
  category: Category;
  amount: number;
  date: string;
  note: string | null;
  animal_id: string | null;
  /** Filled from the milk diary, deliveries, feed purchases or vet costs: edit it there. */
  auto: boolean;
}

interface LedgerSource {
  transactions: Transaction[];
  milk: MilkEntry[];
  customers: Customer[];
  deliveries: Delivery[];
  feedTxns: FeedTxn[];
  health: HealthEvent[];
}

export const deliveryAmount = (d: Delivery, rate: number): number =>
  d.skipped ? 0 : d.litres * (d.rate ?? rate);

/**
 * One money list for the whole farm. Milk sold to the dairy or doodhiya, household deliveries,
 * feed purchases and vet costs are added by themselves, so nobody types them twice.
 */
export function buildLedger(s: LedgerSource, from: string, to: string): LedgerItem[] {
  const items: LedgerItem[] = between(s.transactions, from, to).map(t => ({
    id: t.id,
    type: t.type,
    category: t.category as Category,
    amount: t.amount,
    date: t.date,
    note: t.note,
    animal_id: t.animal_id,
    auto: false,
  }));
  const auto = (
    id: string,
    type: LedgerItem['type'],
    category: Category,
    amount: number,
    date: string,
  ) => items.push({ id, type, category, amount, date, note: null, animal_id: null, auto: true });

  const milkByDay = new Map<string, number>();
  const addMilk = (date: string, amount: number) =>
    milkByDay.set(date, (milkByDay.get(date) ?? 0) + amount);
  for (const e of between(s.milk, from, to)) {
    // Milk for households is counted from the delivery list, home use earns nothing.
    if (e.destination === 'dairy' || e.destination === 'doodhiya') {
      addMilk(e.date, e.litres * (e.rate ?? DEFAULT_MILK_RATE));
    }
  }
  const rates = new Map(s.customers.map(c => [c.id, c.rate ?? 0]));
  for (const d of between(s.deliveries, from, to)) {
    addMilk(d.date, deliveryAmount(d, rates.get(d.customer_id) ?? 0));
  }
  milkByDay.forEach(
    (amount, date) => amount > 0 && auto(`milk-${date}`, 'income', 'milk', amount, date),
  );
  for (const f of between(s.feedTxns, from, to)) {
    if (f.type === 'purchase' && f.amount)
      auto(`feed-${f.id}`, 'expense', 'feed', f.amount, f.date);
  }
  for (const h of between(s.health, from, to)) {
    if (h.cost) auto(`vet-${h.id}`, 'expense', 'vet', h.cost, h.date);
  }
  return items.sort((a, b) => b.date.localeCompare(a.date));
}

export function totals(items: LedgerItem[]) {
  const sum = (type: LedgerItem['type']) =>
    items.filter(i => i.type === type).reduce((n, i) => n + i.amount, 0);
  const income = sum('income');
  const expense = sum('expense');
  return { income, expense, profit: income - expense };
}

export function byCategory(
  items: LedgerItem[],
  type: LedgerItem['type'],
): { category: Category; amount: number }[] {
  const map = new Map<Category, number>();
  for (const i of items)
    if (i.type === type) map.set(i.category, (map.get(i.category) ?? 0) + i.amount);
  return [...map]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
}

// ---- Milk customers -------------------------------------------------------------------

export interface BillSummary {
  litres: number;
  amount: number;
  /** Unpaid from before the period. Negative means advance. */
  previous: number;
  paid: number;
  /** What the customer owes now. Negative means advance. */
  balance: number;
  /** Rates used in the period. More than one when the price changed. */
  rates: number[];
  days: { date: string; litres: number; amount: number; skipped: boolean }[];
}

/** Bill for any period. Payments after the period start count towards it. */
export function billFor(
  customer: Customer,
  deliveries: Delivery[],
  payments: Payment[],
  from: string,
  to: string,
): BillSummary {
  const rate = customer.rate ?? 0;
  const mine = deliveries.filter(d => d.customer_id === customer.id && d.date <= to);
  const paidRows = payments.filter(p => p.customer_id === customer.id);
  const sumPaid = (rows: Payment[]) => rows.reduce((n, p) => n + p.amount, 0);
  const amountOf = (rows: Delivery[]) => rows.reduce((n, d) => n + deliveryAmount(d, rate), 0);

  const byDay = new Map<string, BillSummary['days'][number]>();
  const inPeriod = mine.filter(d => d.date >= from);
  for (const d of inPeriod) {
    const day = byDay.get(d.date) ?? { date: d.date, litres: 0, amount: 0, skipped: true };
    byDay.set(d.date, {
      date: d.date,
      litres: day.litres + (d.skipped ? 0 : d.litres),
      amount: day.amount + deliveryAmount(d, rate),
      skipped: day.skipped && d.skipped,
    });
  }
  const amount = amountOf(inPeriod);
  const previous =
    amountOf(mine.filter(d => d.date < from)) -
    sumPaid(paidRows.filter(p => p.date < from)) -
    customer.advance_balance;
  const paid = sumPaid(paidRows.filter(p => p.date >= from));
  return {
    litres: inPeriod.reduce((n, d) => n + (d.skipped ? 0 : d.litres), 0),
    amount,
    previous,
    paid,
    balance: previous + amount - paid,
    rates: [...new Set(inPeriod.filter(d => !d.skipped).map(d => d.rate ?? rate))],
    days: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
  };
}

/** Balance today, and the part of it that is left over from earlier months. */
export function customerDues(
  customer: Customer,
  deliveries: Delivery[],
  payments: Payment[],
  today: string,
) {
  const month = monthOf(today);
  const bill = billFor(customer, deliveries, payments, monthStart(month), monthEnd(month));
  return { balance: bill.balance, overdue: Math.max(0, bill.previous - bill.paid) };
}

/** What a bill says about itself, worked out from the deliveries and payments. */
export function billState(summary: BillSummary): Pick<Bill, 'total' | 'paid' | 'status'> {
  const paise = (n: number) => Math.round(n * 100) / 100;
  return {
    total: paise(summary.amount),
    paid: paise(summary.paid),
    status: Math.round(summary.balance) <= 0 ? 'paid' : summary.paid > 0 ? 'partial' : 'sent',
  };
}

/** Bills whose saved state no longer fits, for example after a payment. */
export function outdatedBills(
  customer: Customer,
  bills: Bill[],
  deliveries: Delivery[],
  payments: Payment[],
): { id: string; state: Pick<Bill, 'total' | 'paid' | 'status'> }[] {
  return bills
    .filter(b => b.customer_id === customer.id)
    .flatMap(b => {
      const state = billState(
        billFor(customer, deliveries, payments, b.period_start, b.period_end),
      );
      const same = state.total === b.total && state.paid === b.paid && state.status === b.status;
      return same ? [] : [{ id: b.id, state }];
    });
}

// ---- Dairy payment check --------------------------------------------------------------

/** What the dairy or collector should pay for the milk it took in a period. */
export function milkSoldTo(buyer: MilkBuyer, milk: MilkEntry[], from: string, to: string) {
  const rows = between(milk, from, to).filter(e => e.destination === buyer);
  const sum = (list: MilkEntry[]) => list.reduce((n, e) => n + e.litres, 0);
  return {
    litres: sum(rows),
    /** Litres written without a rate; these count at DEFAULT_MILK_RATE. */
    litresNoRate: sum(rows.filter(e => e.rate === null)),
    amount: rows.reduce((n, e) => n + e.litres * (e.rate ?? DEFAULT_MILK_RATE), 0),
    days: new Set(rows.map(e => e.date)).size,
  };
}

// ---- Udhaar ---------------------------------------------------------------------------

export interface PersonBalance {
  name: string;
  /** Positive: they owe us. Negative: we owe them. */
  net: number;
  entries: Udhaar[];
}

export function udhaarByPerson(rows: Udhaar[]): PersonBalance[] {
  const map = new Map<string, PersonBalance>();
  for (const u of rows) {
    const key = u.person_name.trim().toLowerCase();
    const p = map.get(key) ?? { name: u.person_name.trim(), net: 0, entries: [] };
    p.entries.push(u);
    if (!u.settled) p.net += u.direction === 'given' ? u.amount : -u.amount;
    map.set(key, p);
  }
  return [...map.values()]
    .map(p => ({ ...p, entries: p.entries.sort((a, b) => b.date.localeCompare(a.date)) }))
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
}

// ---- Month helpers --------------------------------------------------------------------

/** First day to last day, or to today when it is the current month. */
export function monthRange(month: string, today: string): { from: string; to: string } {
  return { from: monthStart(month), to: month === monthOf(today) ? today : monthEnd(month) };
}

export const lastDays = (today: string, n: number) => ({ from: addDays(today, 1 - n), to: today });
export { daysInMonth };
