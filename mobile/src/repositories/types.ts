import type * as schema from '@/db/schema';

export type { AnimalStatus, MilkDestination, MilkSession, Species } from '@/db/schema';

/** Columns every synced table has. */
export interface BaseRow {
  id: string;
  farm_id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// Rows have the same snake_case names as the SQLite tables in src/db/schema.ts, so an
// op-sqlite repository can return them as they are. Fields marked "NEW" are needed by the
// Phase 1 screens but are not in the database schema yet.
export type Animal = typeof schema.animals.$inferSelect;
export type MilkEntry = typeof schema.milkEntries.$inferSelect;
export type FeedType = typeof schema.feedTypes.$inferSelect;
export type FeedPlan = typeof schema.feedPlans.$inferSelect;
export type FeedTxn = typeof schema.feedStockTxns.$inferSelect;
export type Customer = typeof schema.milkCustomers.$inferSelect & {
  sessions: schema.MilkSession[]; // NEW
  sort_order: number; // NEW: position in the delivery round
};
export type Delivery = typeof schema.milkDeliveries.$inferSelect;
export type Bill = typeof schema.bills.$inferSelect;
export type Transaction = typeof schema.transactions.$inferSelect;
export type Udhaar = typeof schema.udhaar.$inferSelect & {
  date: string; // NEW
  note: string | null; // NEW
};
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
  type: ReminderType;
  /** NEW: vaccine name and so on. ref_id is an animal, or a customer for `payment`. */
  label: string | null;
};

export type Listing = typeof schema.listings.$inferSelect & {
  // NEW: all of these
  mine: boolean;
  breed: string | null;
  age_months: number | null;
  calvings: number | null;
  pregnant: boolean;
  milk_per_day: number | null;
  seller_name: string;
  seller_phone: string;
  distance_km: number;
  photos: string[];
  video: string | null;
  /** Proof shown on verified listings: litres per day for the last 30 days. */
  daily_milk: number[];
  tracked_since: string | null;
  vaccinations: string[];
  last_calving: string | null;
};

// NEW tables
export interface Payment extends BaseRow {
  customer_id: string;
  amount: number;
  method: 'upi' | 'cash';
  date: string;
}
export interface Chat extends BaseRow {
  listing_id: string;
  person_name: string;
  unread: number;
}
export interface Message extends BaseRow {
  chat_id: string;
  mine: boolean;
  text: string;
}
export interface Member extends BaseRow {
  name: string;
  phone: string;
  role: 'owner' | 'member';
  status: 'active' | 'invited';
}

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
  transactions: Transaction;
  udhaar: Udhaar;
  breeding_events: BreedingEvent;
  health_events: HealthEvent;
  reminders: Reminder;
  listings: Listing;
  chats: Chat;
  messages: Message;
  farm_members: Member;
}
export type TableName = keyof Tables;

/** A new row: the repository fills in farm_id and the timestamps (and the id if missing). */
export type NewRow<T> = Omit<T, keyof BaseRow> & { id?: string };

export type Change =
  | { kind: 'insert'; table: TableName; row: Record<string, unknown> & { id?: string } }
  | { kind: 'update'; table: TableName; id: string; patch: Record<string, unknown> };

/** Puts back exactly what a commit changed. */
export type Undo = () => Promise<void>;

/**
 * Everything the screens know about storage. The mock keeps rows in memory; an op-sqlite
 * version implements the same four methods and is swapped in repositories/index.ts.
 */
export interface FarmRepository {
  /** All rows that are not deleted. */
  list<K extends TableName>(table: K): Promise<Tables[K][]>;
  /** Apply several changes together. Either all of them are saved or none. */
  commit(changes: Change[]): Promise<Undo>;
  /** Number of rows changed since the last sync. */
  pendingCount(): Promise<number>;
  sync(): Promise<void>;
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
