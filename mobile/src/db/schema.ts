/**
 * On-device SQLite schema (op-sqlite + Drizzle). Mirrors the farm-owned tables in
 * server/src/db/schema.ts with the SAME snake_case keys, so sync moves rows unchanged.
 *
 * SQLite mapping: uuid -> text, timestamptz -> ISO-8601 text, date -> 'YYYY-MM-DD' text,
 * numeric -> real, boolean -> integer(0/1), enums -> text with a TS union.
 *
 * After changing this file run `npm run db:generate` to create a new migration.
 */
import { index, integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export type Species = 'cow' | 'buffalo' | 'goat' | 'sheep';
export type AnimalStatus = 'milking' | 'dry' | 'pregnant' | 'calf' | 'sold' | 'dead';
export type MilkSession = 'morning' | 'evening';
export type MilkBuyer = 'dairy' | 'doodhiya';
export type MilkDestination = 'dairy' | 'doodhiya' | 'household' | 'home';

/** id + farm_id + timestamps shared by every synced table. */
const base = () => ({
  id: text('id').primaryKey(), // client-generated UUID v4
  farm_id: text('farm_id').notNull(),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
  deleted_at: text('deleted_at'),
});

const bool = (name: string) => integer(name, { mode: 'boolean' });

export const animals = sqliteTable(
  'animals',
  {
    ...base(),
    species: text('species').$type<Species>().notNull(),
    name: text('name'),
    breed: text('breed'),
    tag_no: text('tag_no'),
    birth_date: text('birth_date'),
    photo_url: text('photo_url'),
    status: text('status').$type<AnimalStatus>().notNull().default('milking'),
    mother_id: text('mother_id'),
    purchase_price: real('purchase_price'),
    purchase_date: text('purchase_date'),
  },
  t => [index('animals_farm_updated_idx').on(t.farm_id, t.updated_at)],
);

export const milkEntries = sqliteTable(
  'milk_entries',
  {
    ...base(),
    animal_id: text('animal_id'), // null = whole-can entry
    date: text('date').notNull(),
    session: text('session').$type<MilkSession>().notNull(),
    litres: real('litres').notNull(),
    fat: real('fat'),
    snf: real('snf'),
    rate: real('rate'),
    destination: text('destination').$type<MilkDestination>().notNull().default('dairy'),
  },
  t => [
    index('milk_entries_farm_updated_idx').on(t.farm_id, t.updated_at),
    index('milk_entries_farm_date_idx').on(t.farm_id, t.date),
  ],
);

export const feedTypes = sqliteTable(
  'feed_types',
  {
    ...base(),
    name: text('name').notNull(),
    unit: text('unit').notNull().default('kg'),
    price_per_unit: real('price_per_unit'),
  },
  t => [index('feed_types_farm_updated_idx').on(t.farm_id, t.updated_at)],
);

export const feedPlans = sqliteTable(
  'feed_plans',
  {
    ...base(),
    feed_type_id: text('feed_type_id').notNull(),
    animal_id: text('animal_id'),
    group_status: text('group_status').$type<AnimalStatus>(),
    qty_per_day: real('qty_per_day').notNull(),
  },
  t => [index('feed_plans_farm_updated_idx').on(t.farm_id, t.updated_at)],
);

export const feedStockTxns = sqliteTable(
  'feed_stock_txns',
  {
    ...base(),
    feed_type_id: text('feed_type_id').notNull(),
    type: text('type').$type<'purchase' | 'consume' | 'adjust'>().notNull(),
    qty: real('qty').notNull(),
    amount: real('amount'),
    date: text('date').notNull(),
    shop_name: text('shop_name'),
    paid: bool('paid').notNull().default(true),
  },
  t => [index('feed_stock_txns_farm_updated_idx').on(t.farm_id, t.updated_at)],
);

export const milkCustomers = sqliteTable(
  'milk_customers',
  {
    ...base(),
    name: text('name').notNull(),
    phone: text('phone'),
    default_litres: real('default_litres'),
    rate: real('rate'),
    advance_balance: real('advance_balance').notNull().default(0),
    sessions: text('sessions', { mode: 'json' })
      .$type<MilkSession[]>()
      .notNull()
      .default(['morning']),
    sort_order: integer('sort_order').notNull().default(0), // position in the delivery round
  },
  t => [index('milk_customers_farm_updated_idx').on(t.farm_id, t.updated_at)],
);

export const milkDeliveries = sqliteTable(
  'milk_deliveries',
  {
    ...base(),
    customer_id: text('customer_id').notNull(),
    date: text('date').notNull(),
    session: text('session').$type<MilkSession>().notNull(),
    litres: real('litres').notNull(),
    rate: real('rate'),
    skipped: bool('skipped').notNull().default(false),
  },
  t => [
    index('milk_deliveries_farm_updated_idx').on(t.farm_id, t.updated_at),
    index('milk_deliveries_customer_date_idx').on(t.customer_id, t.date),
  ],
);

export const bills = sqliteTable(
  'bills',
  {
    ...base(),
    customer_id: text('customer_id').notNull(),
    period_start: text('period_start').notNull(),
    period_end: text('period_end').notNull(),
    total: real('total').notNull(),
    paid: real('paid').notNull().default(0),
    status: text('status')
      .$type<'draft' | 'sent' | 'partial' | 'paid'>()
      .notNull()
      .default('draft'),
  },
  t => [index('bills_farm_updated_idx').on(t.farm_id, t.updated_at)],
);

export const customerPayments = sqliteTable(
  'customer_payments',
  {
    ...base(),
    customer_id: text('customer_id').notNull(),
    amount: real('amount').notNull(),
    method: text('method').$type<'upi' | 'cash'>().notNull().default('cash'),
    date: text('date').notNull(),
  },
  t => [
    index('customer_payments_farm_updated_idx').on(t.farm_id, t.updated_at),
    index('customer_payments_customer_idx').on(t.customer_id),
  ],
);

/** What the dairy or milk collector paid for a period, next to what the milk diary says. */
export const dairyPayments = sqliteTable(
  'dairy_payments',
  {
    ...base(),
    buyer: text('buyer').$type<MilkBuyer>().notNull(),
    period_start: text('period_start').notNull(),
    period_end: text('period_end').notNull(),
    expected: real('expected').notNull(),
    received: real('received').notNull(),
  },
  t => [index('dairy_payments_farm_updated_idx').on(t.farm_id, t.updated_at)],
);

export const transactions = sqliteTable(
  'transactions',
  {
    ...base(),
    type: text('type').$type<'income' | 'expense'>().notNull(),
    category: text('category').notNull(),
    amount: real('amount').notNull(),
    date: text('date').notNull(),
    animal_id: text('animal_id'),
    note: text('note'),
  },
  t => [
    index('transactions_farm_updated_idx').on(t.farm_id, t.updated_at),
    index('transactions_farm_date_idx').on(t.farm_id, t.date),
  ],
);

export const udhaar = sqliteTable(
  'udhaar',
  {
    ...base(),
    person_name: text('person_name').notNull(),
    phone: text('phone'),
    direction: text('direction').$type<'given' | 'taken'>().notNull(),
    amount: real('amount').notNull(),
    settled: bool('settled').notNull().default(false),
    // SQLite needs a fixed default to add a NOT NULL column. Every row sets its own date.
    date: text('date').notNull().default('1970-01-01'),
    note: text('note'),
  },
  t => [index('udhaar_farm_updated_idx').on(t.farm_id, t.updated_at)],
);

export const breedingEvents = sqliteTable(
  'breeding_events',
  {
    ...base(),
    animal_id: text('animal_id').notNull(),
    type: text('type').$type<'heat' | 'ai' | 'pd' | 'calving' | 'dry_off'>().notNull(),
    date: text('date').notNull(),
    bull_or_semen: text('bull_or_semen'),
    result: text('result'),
    expected_date: text('expected_date'),
  },
  t => [index('breeding_events_farm_updated_idx').on(t.farm_id, t.updated_at)],
);

export const healthEvents = sqliteTable(
  'health_events',
  {
    ...base(),
    animal_id: text('animal_id').notNull(),
    type: text('type').$type<'vaccination' | 'deworming' | 'treatment'>().notNull(),
    name: text('name').notNull(),
    date: text('date').notNull(),
    next_due_date: text('next_due_date'),
    cost: real('cost'),
    vet_name: text('vet_name'),
    withdrawal_until: text('withdrawal_until'),
  },
  t => [index('health_events_farm_updated_idx').on(t.farm_id, t.updated_at)],
);

export const reminders = sqliteTable(
  'reminders',
  {
    ...base(),
    type: text('type').notNull(),
    ref_id: text('ref_id'),
    due_date: text('due_date').notNull(),
    done: bool('done').notNull().default(false),
    label: text('label'), // vaccine name and so on
  },
  t => [
    index('reminders_farm_updated_idx').on(t.farm_id, t.updated_at),
    index('reminders_farm_due_idx').on(t.farm_id, t.due_date),
  ],
);

// Not used: listings live only on the server, because they are for everybody (src/api/mandi.ts).
// The two empty tables stay, so no migration is needed on phones that already have them.
export const listings = sqliteTable(
  'listings',
  {
    ...base(),
    animal_id: text('animal_id'),
    species: text('species').$type<Species>().notNull(),
    price: real('price').notNull(),
    location: text('location'),
    description: text('description'),
    listing_type: text('listing_type').$type<'general' | 'verified'>().notNull().default('general'),
    verified_at: text('verified_at'),
    status: text('status').$type<'active' | 'sold' | 'removed'>().notNull().default('active'),
  },
  t => [index('listings_farm_updated_idx').on(t.farm_id, t.updated_at)],
);

export const listingMedia = sqliteTable(
  'listing_media',
  {
    ...base(),
    listing_id: text('listing_id').notNull(),
    url: text('url').notNull(),
    type: text('type').$type<'photo' | 'video'>().notNull().default('photo'),
  },
  t => [index('listing_media_farm_updated_idx').on(t.farm_id, t.updated_at)],
);

/** Local-only key/value store: app settings, session, sync cursors. Never synced. */
export const kv = sqliteTable('kv', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

/**
 * Local-only list of rows the server does not have yet. SQLite triggers (migration 0003) add
 * every insert and update, so no part of the app can forget it. Sync takes a row out when the
 * server has accepted exactly that version.
 */
export const outbox = sqliteTable(
  'outbox',
  {
    table_name: text('table_name').notNull(),
    row_id: text('row_id').notNull(),
    farm_id: text('farm_id').notNull(),
    updated_at: text('updated_at').notNull(),
  },
  t => [
    primaryKey({ columns: [t.table_name, t.row_id] }),
    index('outbox_farm_idx').on(t.farm_id, t.table_name),
  ],
);

/** Same names and order as the server's `syncTables` (parents before children). */
export const syncTables = {
  animals,
  feed_types: feedTypes,
  milk_customers: milkCustomers,
  milk_entries: milkEntries,
  feed_plans: feedPlans,
  feed_stock_txns: feedStockTxns,
  milk_deliveries: milkDeliveries,
  customer_payments: customerPayments,
  bills,
  dairy_payments: dairyPayments,
  transactions,
  udhaar,
  breeding_events: breedingEvents,
  health_events: healthEvents,
  reminders,
} as const;

export type SyncTableName = keyof typeof syncTables;
