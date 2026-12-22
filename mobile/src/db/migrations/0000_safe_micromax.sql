CREATE TABLE `animals` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`species` text NOT NULL,
	`name` text,
	`breed` text,
	`tag_no` text,
	`birth_date` text,
	`photo_url` text,
	`status` text DEFAULT 'milking' NOT NULL,
	`mother_id` text,
	`purchase_price` real,
	`purchase_date` text
);
--> statement-breakpoint
CREATE INDEX `animals_farm_updated_idx` ON `animals` (`farm_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `bills` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`customer_id` text NOT NULL,
	`period_start` text NOT NULL,
	`period_end` text NOT NULL,
	`total` real NOT NULL,
	`paid` real DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `bills_farm_updated_idx` ON `bills` (`farm_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `breeding_events` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`animal_id` text NOT NULL,
	`type` text NOT NULL,
	`date` text NOT NULL,
	`bull_or_semen` text,
	`result` text,
	`expected_date` text
);
--> statement-breakpoint
CREATE INDEX `breeding_events_farm_updated_idx` ON `breeding_events` (`farm_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `feed_plans` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`feed_type_id` text NOT NULL,
	`animal_id` text,
	`group_status` text,
	`qty_per_day` real NOT NULL
);
--> statement-breakpoint
CREATE INDEX `feed_plans_farm_updated_idx` ON `feed_plans` (`farm_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `feed_stock_txns` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`feed_type_id` text NOT NULL,
	`type` text NOT NULL,
	`qty` real NOT NULL,
	`amount` real,
	`date` text NOT NULL,
	`shop_name` text,
	`paid` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE INDEX `feed_stock_txns_farm_updated_idx` ON `feed_stock_txns` (`farm_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `feed_types` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`name` text NOT NULL,
	`unit` text DEFAULT 'kg' NOT NULL,
	`price_per_unit` real
);
--> statement-breakpoint
CREATE INDEX `feed_types_farm_updated_idx` ON `feed_types` (`farm_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `health_events` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`animal_id` text NOT NULL,
	`type` text NOT NULL,
	`name` text NOT NULL,
	`date` text NOT NULL,
	`next_due_date` text,
	`cost` real,
	`vet_name` text,
	`withdrawal_until` text
);
--> statement-breakpoint
CREATE INDEX `health_events_farm_updated_idx` ON `health_events` (`farm_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `kv` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `listing_media` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`listing_id` text NOT NULL,
	`url` text NOT NULL,
	`type` text DEFAULT 'photo' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `listing_media_farm_updated_idx` ON `listing_media` (`farm_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `listings` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`animal_id` text,
	`species` text NOT NULL,
	`price` real NOT NULL,
	`location` text,
	`description` text,
	`listing_type` text DEFAULT 'general' NOT NULL,
	`verified_at` text,
	`status` text DEFAULT 'active' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `listings_farm_updated_idx` ON `listings` (`farm_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `milk_customers` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`name` text NOT NULL,
	`phone` text,
	`default_litres` real,
	`rate` real,
	`advance_balance` real DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `milk_customers_farm_updated_idx` ON `milk_customers` (`farm_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `milk_deliveries` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`customer_id` text NOT NULL,
	`date` text NOT NULL,
	`session` text NOT NULL,
	`litres` real NOT NULL,
	`rate` real,
	`skipped` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE INDEX `milk_deliveries_farm_updated_idx` ON `milk_deliveries` (`farm_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `milk_deliveries_customer_date_idx` ON `milk_deliveries` (`customer_id`,`date`);--> statement-breakpoint
CREATE TABLE `milk_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`animal_id` text,
	`date` text NOT NULL,
	`session` text NOT NULL,
	`litres` real NOT NULL,
	`fat` real,
	`snf` real,
	`rate` real,
	`destination` text DEFAULT 'dairy' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `milk_entries_farm_updated_idx` ON `milk_entries` (`farm_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `milk_entries_farm_date_idx` ON `milk_entries` (`farm_id`,`date`);--> statement-breakpoint
CREATE TABLE `reminders` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`type` text NOT NULL,
	`ref_id` text,
	`due_date` text NOT NULL,
	`done` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE INDEX `reminders_farm_updated_idx` ON `reminders` (`farm_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `reminders_farm_due_idx` ON `reminders` (`farm_id`,`due_date`);--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`type` text NOT NULL,
	`category` text NOT NULL,
	`amount` real NOT NULL,
	`date` text NOT NULL,
	`animal_id` text,
	`note` text
);
--> statement-breakpoint
CREATE INDEX `transactions_farm_updated_idx` ON `transactions` (`farm_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `transactions_farm_date_idx` ON `transactions` (`farm_id`,`date`);--> statement-breakpoint
CREATE TABLE `udhaar` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`person_name` text NOT NULL,
	`phone` text,
	`direction` text NOT NULL,
	`amount` real NOT NULL,
	`settled` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE INDEX `udhaar_farm_updated_idx` ON `udhaar` (`farm_id`,`updated_at`);