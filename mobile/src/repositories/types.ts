import type * as schema from '@/db/schema';

export type { AnimalStatus, MilkBuyer, MilkDestination, MilkSession, Species } from '@/db/schema';

/** Columns every synced table has. */
export interface BaseRow {
  id: string;
  farm_id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// Rows are exactly what is in the SQLite tables (src/db/schema.ts), with the same names.
export type Animal = typeof schema.animals.$inferSelect;
export type MilkEntry = typeof schema.milkEntries.$inferSelect;
export type FeedType = typeof schema.feedTypes.$inferSelect;
export type FeedPlan = typeof schema.feedPlans.$inferSelect;
export type FeedTxn = typeof schema.feedStockTxns.$inferSelect;
export type Customer = typeof schema.milkCustomers.$inferSelect;
export type Delivery = typeof schema.milkDeliveries.$inferSelect;
export type Bill = typeof schema.bills.$inferSelect;
export type Payment = typeof schema.customerPayments.$inferSelect;
export type DairyPayment = typeof schema.dairyPayments.$inferSelect;
export type Transaction = typeof schema.transactions.$inferSelect;
export type Udhaar = typeof schema.udhaar.$inferSelect;
export type BreedingEvent = typeof schema.breedingEvents.$inferSelect;
export type BreedingType = BreedingEvent['type'];
export type HealthEvent = typeof schema.healthEvents.$inferSelect;
export type HealthType = HealthEvent['type'];

export type ReminderType =
  | 'vaccination'
  | 'deworming'
  | 'heat_check'
  | 'pregnancy_check'
  | 'calving'
  | 'payment';
export type Reminder = Omit<typeof schema.reminders.$inferSelect, 'type'> & {
  /** ref_id is an animal, or a customer for `payment`. */
  type: ReminderType;
};

export interface Tables {
  animals: Animal;
  milk_entries: MilkEntry;
  feed_types: FeedType;
  feed_plans: FeedPlan;
  feed_stock_txns: FeedTxn;
  milk_customers: Customer;
  milk_deliveries: Delivery;
  customer_payments: Payment;
  bills: Bill;
  dairy_payments: DairyPayment;
  transactions: Transaction;
  udhaar: Udhaar;
  breeding_events: BreedingEvent;
  health_events: HealthEvent;
  reminders: Reminder;
}
export type TableName = keyof Tables;

/** A new row: the repository fills in farm_id and the timestamps (and the id if missing). */
export type NewRow<T> = Omit<T, keyof BaseRow> & { id?: string };

export type Change =
  | { kind: 'insert'; table: TableName; row: Record<string, unknown> & { id?: string } }
  | { kind: 'update'; table: TableName; id: string; patch: Record<string, unknown> };

/** Puts back exactly what a commit changed. */
export type Undo = () => Promise<void>;

/** Everything the screens know about storage. Mandi is not here: it lives on the server. */
export interface FarmRepository {
  /** All rows that are not deleted. */
  list<K extends TableName>(table: K): Promise<Tables[K][]>;
  /** These rows, without the deleted ones. */
  find<K extends TableName>(table: K, ids: string[]): Promise<Tables[K][]>;
  /** Apply several changes together. Either all of them are saved or none. */
  commit(changes: Change[]): Promise<Undo>;
}

// Typed builders, so a wrong column name is a compile error.
export const insert = <K extends TableName>(table: K, row: NewRow<Tables[K]>): Change => ({
  kind: 'insert',
  table,
  row: row as Record<string, unknown>,
});
export const update = <K extends TableName>(
  table: K,
  id: string,
  patch: Partial<Omit<Tables[K], keyof BaseRow>>,
): Change => ({ kind: 'update', table, id, patch: patch as Record<string, unknown> });
/** Soft delete, so the deletion also syncs and can be undone. */
export const remove = (table: TableName, id: string): Change => ({
  kind: 'update',
  table,
  id,
  patch: { deleted_at: new Date().toISOString() },
});
