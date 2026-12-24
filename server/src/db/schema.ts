/**
 * Gomata — Phase 1 Postgres schema (Neon).
 *
 * Conventions
 * - `id` is a UUID generated on the client (offline-first), so there is no DB default.
 *   Server-created rows (users/farms at first login) use crypto.randomUUID().
 * - Every farm-owned row has `farm_id`, `created_at`, `updated_at`, `deleted_at`.
 *   Deletes are soft (set `deleted_at`) so they can sync to other devices.
 * - Property names are snake_case on purpose: the same keys are used in the mobile
 *   SQLite schema and on the wire, so sync can move rows without any mapping.
 * - Money / quantities are numeric (returned as strings by the driver).
 */
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgSequence,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
  primaryKey,
} from 'drizzle-orm/pg-core';

// ---------- enums ----------
export const languageEnum = pgEnum('language', ['en', 'hi', 'te', 'ta', 'kn']);
export const farmRoleEnum = pgEnum('farm_role', ['owner', 'member', 'staff']);
export const speciesEnum = pgEnum('species', ['cow', 'buffalo', 'goat', 'sheep']);
export const animalStatusEnum = pgEnum('animal_status', [
  'milking',
  'dry',
  'pregnant',
  'calf',
  'sold',
  'dead',
]);
export const milkSessionEnum = pgEnum('milk_session', ['morning', 'evening']);
export const milkDestinationEnum = pgEnum('milk_destination', [
  'dairy',
  'doodhiya',
  'household',
  'home',
]);
export const feedTxnTypeEnum = pgEnum('feed_txn_type', ['purchase', 'consume', 'adjust']);
export const billStatusEnum = pgEnum('bill_status', ['draft', 'sent', 'partial', 'paid']);
export const txnTypeEnum = pgEnum('txn_type', ['income', 'expense']);
export const udhaarDirectionEnum = pgEnum('udhaar_direction', ['given', 'taken']);
export const breedingTypeEnum = pgEnum('breeding_type', ['heat', 'ai', 'pd', 'calving', 'dry_off']);
export const healthTypeEnum = pgEnum('health_type', ['vaccination', 'deworming', 'treatment']);
export const listingTypeEnum = pgEnum('listing_type', ['general', 'verified']);
export const listingStatusEnum = pgEnum('listing_status', ['active', 'sold', 'removed']);
export const paymentMethodEnum = pgEnum('payment_method', ['upi', 'cash']);
export const milkBuyerEnum = pgEnum('milk_buyer', ['dairy', 'doodhiya']);
export const mediaTypeEnum = pgEnum('media_type', ['photo', 'video']);

// ---------- shared columns ----------
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

const timestamps = {
  created_at: ts('created_at').notNull().defaultNow(),
  updated_at: ts('updated_at').notNull().defaultNow(),
  deleted_at: ts('deleted_at'),
};

const money = (name: string) => numeric(name, { precision: 12, scale: 2 });
const qty = (name: string) => numeric(name, { precision: 10, scale: 2 });

/**
 * Numbers every write in the order the server received it. Phones ask for "everything after
 * number N", so an entry made offline and sent days later still reaches the other phones.
 */
export const syncSeq = pgSequence('sync_seq');
export const nextSeq = sql`nextval('sync_seq')`;

/** id + farm_id (FK) + timestamps + change number, with a (farm_id, seq) index for sync. */
const farmOwned = () => ({
  id: uuid('id').primaryKey(),
  farm_id: uuid('farm_id')
    .notNull()
    .references(() => farms.id, { onDelete: 'cascade' }),
  ...timestamps,
  seq: bigint('seq', { mode: 'number' }).notNull().default(nextSeq),
});

// ---------- identity ----------
export const farms = pgTable('farms', {
  id: uuid('id').primaryKey(),
  // A farm's own id is its farm_id; kept as a column too so every table can be filtered the same way.
  farm_id: uuid('farm_id').notNull(),
  name: text('name').notNull(),
  village: text('village'),
  district: text('district'),
  state: text('state'),
  // Shown on milk bills, the same for everyone on the farm.
  phone: text('phone'),
  upi_id: text('upi_id'),
  owner_id: uuid('owner_id').references((): AnyPgColumn => users.id),
  ...timestamps,
}, t => [index('farms_farm_updated_idx').on(t.farm_id, t.updated_at)]);

export const users = pgTable('users', {
  id: uuid('id').primaryKey(),
  // The user's current/default farm. Membership in many farms lives in farm_members.
  farm_id: uuid('farm_id').references((): AnyPgColumn => farms.id, { onDelete: 'set null' }),
  // Email + password login for now; phone (OTP) login comes later, so phone is optional.
  email: text('email'), // stored trimmed + lowercase
  password_hash: text('password_hash'), // scrypt, see src/auth/password.ts
  phone: text('phone'),
  name: text('name'),
  language: languageEnum('language').notNull().default('en'),
  ...timestamps,
}, t => [
  uniqueIndex('users_phone_uq').on(t.phone),
  uniqueIndex('users_email_uq').on(t.email),
  index('users_farm_updated_idx').on(t.farm_id, t.updated_at),
]);

export const farmMembers = pgTable('farm_members', {
  ...farmOwned(),
  user_id: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: farmRoleEnum('role').notNull().default('member'),
}, t => [
  index('farm_members_farm_seq_idx').on(t.farm_id, t.seq),
  uniqueIndex('farm_members_farm_user_uq').on(t.farm_id, t.user_id),
  index('farm_members_user_idx').on(t.user_id),
]);

/** The owner sends the code to the phone number. Whoever enters it joins the farm, once. */
export const farmInvites = pgTable('farm_invites', {
  ...farmOwned(),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  code: text('code').notNull(),
  expires_at: ts('expires_at').notNull(),
  accepted_at: ts('accepted_at'),
  accepted_by: uuid('accepted_by').references(() => users.id, { onDelete: 'set null' }),
}, t => [
  uniqueIndex('farm_invites_code_uq').on(t.code),
  index('farm_invites_farm_seq_idx').on(t.farm_id, t.seq),
]);

// ---------- animals ----------
export const animals = pgTable('animals', {
  ...farmOwned(),
  species: speciesEnum('species').notNull(),
  name: text('name'),
  breed: text('breed'),
  tag_no: text('tag_no'),
  birth_date: date('birth_date'),
  photo_url: text('photo_url'),
  status: animalStatusEnum('status').notNull().default('milking'),
  mother_id: uuid('mother_id').references((): AnyPgColumn => animals.id, { onDelete: 'set null' }),
  purchase_price: money('purchase_price'),
  purchase_date: date('purchase_date'),
}, t => [
  index('animals_farm_seq_idx').on(t.farm_id, t.seq),
  index('animals_farm_tag_idx').on(t.farm_id, t.tag_no),
]);

// ---------- milk ----------
export const milkEntries = pgTable('milk_entries', {
  ...farmOwned(),
  // null = whole-can entry for the farm, not a single animal
  animal_id: uuid('animal_id').references(() => animals.id, { onDelete: 'set null' }),
  date: date('date').notNull(),
  session: milkSessionEnum('session').notNull(),
  litres: qty('litres').notNull(),
  fat: numeric('fat', { precision: 4, scale: 2 }),
  snf: numeric('snf', { precision: 4, scale: 2 }),
  rate: money('rate'),
  destination: milkDestinationEnum('destination').notNull().default('dairy'),
}, t => [
  index('milk_entries_farm_seq_idx').on(t.farm_id, t.seq),
  index('milk_entries_farm_date_idx').on(t.farm_id, t.date),
  index('milk_entries_animal_idx').on(t.animal_id),
]);

// ---------- feed ----------
export const feedTypes = pgTable('feed_types', {
  ...farmOwned(),
  name: text('name').notNull(),
  unit: text('unit').notNull().default('kg'),
  price_per_unit: money('price_per_unit'),
}, t => [index('feed_types_farm_seq_idx').on(t.farm_id, t.seq)]);

export const feedPlans = pgTable('feed_plans', {
  ...farmOwned(),
  feed_type_id: uuid('feed_type_id').notNull().references(() => feedTypes.id, { onDelete: 'cascade' }),
  // Either a single animal, or a group of animals by status (e.g. all 'milking').
  animal_id: uuid('animal_id').references(() => animals.id, { onDelete: 'cascade' }),
  group_status: animalStatusEnum('group_status'),
  qty_per_day: qty('qty_per_day').notNull(),
}, t => [
  index('feed_plans_farm_seq_idx').on(t.farm_id, t.seq),
  index('feed_plans_feed_type_idx').on(t.feed_type_id),
]);

export const feedStockTxns = pgTable('feed_stock_txns', {
  ...farmOwned(),
  feed_type_id: uuid('feed_type_id').notNull().references(() => feedTypes.id, { onDelete: 'cascade' }),
  type: feedTxnTypeEnum('type').notNull(),
  qty: qty('qty').notNull(),
  amount: money('amount'),
  date: date('date').notNull(),
  shop_name: text('shop_name'),
  paid: boolean('paid').notNull().default(true),
}, t => [
  index('feed_stock_txns_farm_seq_idx').on(t.farm_id, t.seq),
  index('feed_stock_txns_feed_type_idx').on(t.feed_type_id),
]);

// ---------- milk customers (doorstep delivery khata) ----------
export const milkCustomers = pgTable('milk_customers', {
  ...farmOwned(),
  name: text('name').notNull(),
  phone: text('phone'),
  default_litres: qty('default_litres'),
  rate: money('rate'),
  advance_balance: money('advance_balance').notNull().default('0'),
  sessions: jsonb('sessions').$type<('morning' | 'evening')[]>().notNull().default(['morning']),
  sort_order: integer('sort_order').notNull().default(0), // position in the delivery round
}, t => [index('milk_customers_farm_seq_idx').on(t.farm_id, t.seq)]);

export const milkDeliveries = pgTable('milk_deliveries', {
  ...farmOwned(),
  customer_id: uuid('customer_id').notNull().references(() => milkCustomers.id, { onDelete: 'cascade' }),
  date: date('date').notNull(),
  session: milkSessionEnum('session').notNull(),
  litres: qty('litres').notNull(),
  rate: money('rate'),
  skipped: boolean('skipped').notNull().default(false),
}, t => [
  index('milk_deliveries_farm_seq_idx').on(t.farm_id, t.seq),
  index('milk_deliveries_customer_date_idx').on(t.customer_id, t.date),
]);

export const bills = pgTable('bills', {
  ...farmOwned(),
  customer_id: uuid('customer_id').notNull().references(() => milkCustomers.id, { onDelete: 'cascade' }),
  period_start: date('period_start').notNull(),
  period_end: date('period_end').notNull(),
  total: money('total').notNull(),
  paid: money('paid').notNull().default('0'),
  status: billStatusEnum('status').notNull().default('draft'),
}, t => [
  index('bills_farm_seq_idx').on(t.farm_id, t.seq),
  index('bills_customer_idx').on(t.customer_id),
]);

export const customerPayments = pgTable('customer_payments', {
  ...farmOwned(),
  customer_id: uuid('customer_id').notNull().references(() => milkCustomers.id, { onDelete: 'cascade' }),
  amount: money('amount').notNull(),
  method: paymentMethodEnum('method').notNull().default('cash'),
  date: date('date').notNull(),
}, t => [
  index('customer_payments_farm_seq_idx').on(t.farm_id, t.seq),
  index('customer_payments_customer_idx').on(t.customer_id),
]);

/** What the dairy or milk collector paid for a period, next to what the milk diary says. */
export const dairyPayments = pgTable('dairy_payments', {
  ...farmOwned(),
  buyer: milkBuyerEnum('buyer').notNull(),
  period_start: date('period_start').notNull(),
  period_end: date('period_end').notNull(),
  expected: money('expected').notNull(),
  received: money('received').notNull(),
}, t => [index('dairy_payments_farm_seq_idx').on(t.farm_id, t.seq)]);

// ---------- money ----------
export const transactions = pgTable('transactions', {
  ...farmOwned(),
  type: txnTypeEnum('type').notNull(),
  category: text('category').notNull(),
  amount: money('amount').notNull(),
  date: date('date').notNull(),
  animal_id: uuid('animal_id').references(() => animals.id, { onDelete: 'set null' }),
  note: text('note'),
}, t => [
  index('transactions_farm_seq_idx').on(t.farm_id, t.seq),
  index('transactions_farm_date_idx').on(t.farm_id, t.date),
]);

export const udhaar = pgTable('udhaar', {
  ...farmOwned(),
  person_name: text('person_name').notNull(),
  phone: text('phone'),
  direction: udhaarDirectionEnum('direction').notNull(),
  amount: money('amount').notNull(),
  settled: boolean('settled').notNull().default(false),
  date: date('date').notNull().defaultNow(),
  note: text('note'),
}, t => [index('udhaar_farm_seq_idx').on(t.farm_id, t.seq)]);

// ---------- breeding & health ----------
export const breedingEvents = pgTable('breeding_events', {
  ...farmOwned(),
  animal_id: uuid('animal_id').notNull().references(() => animals.id, { onDelete: 'cascade' }),
  type: breedingTypeEnum('type').notNull(),
  date: date('date').notNull(),
  bull_or_semen: text('bull_or_semen'),
  result: text('result'),
  expected_date: date('expected_date'),
}, t => [
  index('breeding_events_farm_seq_idx').on(t.farm_id, t.seq),
  index('breeding_events_animal_idx').on(t.animal_id),
]);

export const healthEvents = pgTable('health_events', {
  ...farmOwned(),
  animal_id: uuid('animal_id').notNull().references(() => animals.id, { onDelete: 'cascade' }),
  type: healthTypeEnum('type').notNull(),
  name: text('name').notNull(),
  date: date('date').notNull(),
  next_due_date: date('next_due_date'),
  cost: money('cost'),
  vet_name: text('vet_name'),
  // milk from this animal should not be sold until this date (antibiotics etc.)
  withdrawal_until: date('withdrawal_until'),
}, t => [
  index('health_events_farm_seq_idx').on(t.farm_id, t.seq),
  index('health_events_animal_idx').on(t.animal_id),
]);

export const reminders = pgTable('reminders', {
  ...farmOwned(),
  type: text('type').notNull(), // e.g. 'vaccination', 'pd_check', 'calving', 'bill'
  ref_id: uuid('ref_id'), // id of the related row (health_event, breeding_event, bill...)
  due_date: date('due_date').notNull(),
  done: boolean('done').notNull().default(false),
  label: text('label'), // vaccine name and so on
}, t => [
  index('reminders_farm_seq_idx').on(t.farm_id, t.seq),
  index('reminders_farm_due_idx').on(t.farm_id, t.due_date).where(sql`${t.done} = false`),
]);

// ---------- mandi (marketplace) ----------
// These tables are not synced: everybody sees listings of other farms, and only the server may
// say that one is verified. The app uses the /mandi routes.
/** What buyers see of the records behind a verified listing. */
export interface ListingProof {
  average: number;
  /** Litres of each of the 30 days, oldest first. */
  daily: number[];
  tracked_since: string | null;
  vaccinations: string[];
}

export const listings = pgTable('listings', {
  ...farmOwned(),
  animal_id: uuid('animal_id').references(() => animals.id, { onDelete: 'set null' }),
  species: speciesEnum('species').notNull(),
  price: money('price').notNull(),
  location: text('location'), // village
  district: text('district'),
  description: text('description'),
  /** What the seller asked for. Buyers see a tick only while `tick_lost` is empty as well. */
  listing_type: listingTypeEnum('listing_type').notNull().default('general'),
  verified_at: ts('verified_at'),
  /** Why the tick is away: 'tracking', 'records' or 'reports'. */
  tick_lost: text('tick_lost'),
  /** Day (India) the records were last checked. */
  checked_on: date('checked_on'),
  proof: jsonb('proof').$type<ListingProof>(),
  status: listingStatusEnum('status').notNull().default('active'),
  /** Taken out of the market after many reports, until somebody has looked at it. */
  hidden: boolean('hidden').notNull().default(false),
  sold_at: ts('sold_at'),
  // Copied from the animal's record, so buyers never read another farm's tables.
  breed: text('breed'),
  age_months: integer('age_months'),
  calvings: integer('calvings'),
  last_calving: date('last_calving'),
  pregnant: boolean('pregnant').notNull().default(false),
  milk_per_day: qty('milk_per_day'),
  seller_name: text('seller_name'),
  seller_phone: text('seller_phone'),
}, t => [
  index('listings_farm_seq_idx').on(t.farm_id, t.seq),
  index('listings_status_species_idx').on(t.status, t.species),
  // One animal cannot be for sale twice.
  uniqueIndex('listings_animal_active_uq').on(t.animal_id)
    .where(sql`${t.status} = 'active' and ${t.deleted_at} is null`),
]);

export const listingMedia = pgTable('listing_media', {
  ...farmOwned(),
  listing_id: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
  url: text('url').notNull(),
  type: mediaTypeEnum('type').notNull().default('photo'),
  position: integer('position').notNull().default(0),
}, t => [
  index('listing_media_farm_seq_idx').on(t.farm_id, t.seq),
  index('listing_media_listing_idx').on(t.listing_id),
  index('listing_media_url_idx').on(t.url),
]);

/** One buyer and one listing. Everybody on the seller's farm can answer. */
export const chats = pgTable('chats', {
  id: uuid('id').primaryKey(),
  listing_id: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
  seller_farm_id: uuid('seller_farm_id').notNull().references(() => farms.id, { onDelete: 'cascade' }),
  buyer_id: uuid('buyer_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  buyer_read_at: ts('buyer_read_at'),
  seller_read_at: ts('seller_read_at'),
  last_message_at: ts('last_message_at').notNull().defaultNow(),
  created_at: ts('created_at').notNull().defaultNow(),
}, t => [
  uniqueIndex('chats_listing_buyer_uq').on(t.listing_id, t.buyer_id),
  index('chats_buyer_idx').on(t.buyer_id, t.last_message_at),
  index('chats_seller_idx').on(t.seller_farm_id, t.last_message_at),
]);

export const chatMessages = pgTable('chat_messages', {
  id: uuid('id').primaryKey(), // chosen by the phone, so sending again makes no second message
  chat_id: uuid('chat_id').notNull().references(() => chats.id, { onDelete: 'cascade' }),
  sender_id: uuid('sender_id').references(() => users.id, { onDelete: 'set null' }),
  from_seller: boolean('from_seller').notNull(),
  text: text('text').notNull(),
  created_at: ts('created_at').notNull().defaultNow(),
}, t => [index('chat_messages_chat_idx').on(t.chat_id, t.created_at)]);

export const listingReports = pgTable('listing_reports', {
  id: uuid('id').primaryKey(),
  listing_id: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
  // Kept apart from the listing, so posting the same animal again does not wipe its reports.
  animal_id: uuid('animal_id').references(() => animals.id, { onDelete: 'set null' }),
  reporter_id: uuid('reporter_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  reason: text('reason').notNull(),
  created_at: ts('created_at').notNull().defaultNow(),
}, t => [
  uniqueIndex('listing_reports_listing_user_uq').on(t.listing_id, t.reporter_id),
  index('listing_reports_animal_idx').on(t.animal_id),
]);

/** The seller hands the animal's record to the buyer, who then takes it into their own farm. */
export const animalTransfers = pgTable('animal_transfers', {
  id: uuid('id').primaryKey(),
  listing_id: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
  animal_id: uuid('animal_id').notNull().references(() => animals.id, { onDelete: 'cascade' }),
  to_user_id: uuid('to_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  price: money('price').notNull(),
  /** 'offered', 'accepted' or 'declined' */
  status: text('status').notNull().default('offered'),
  to_farm_id: uuid('to_farm_id').references(() => farms.id, { onDelete: 'set null' }),
  ...timestamps,
}, t => [
  uniqueIndex('animal_transfers_listing_uq').on(t.listing_id),
  index('animal_transfers_to_idx').on(t.to_user_id, t.status),
]);

/** How often a page was opened, per day and app version. No person and no farm. */
export const appUsage = pgTable('app_usage', {
  day: date('day', { mode: 'string' }).notNull(),
  name: text('name').notNull(),
  version: text('version').notNull(),
  count: integer('count').notNull(),
}, t => [primaryKey({ columns: [t.day, t.name, t.version] })]);

/** Mistakes in the app, the same ones counted together. */
export const appErrors = pgTable('app_errors', {
  id: text('id').primaryKey(),
  version: text('version').notNull(),
  message: text('message').notNull(),
  stack: text('stack').notNull(),
  page: text('page').notNull(),
  fatal: boolean('fatal').notNull(),
  count: integer('count').notNull().default(1),
  first_seen: timestamp('first_seen', { withTimezone: true }).notNull().defaultNow(),
  last_seen: timestamp('last_seen', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Tables the mobile app syncs (push + pull). Order matters for push:
 * parents before children so foreign keys resolve.
 */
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
