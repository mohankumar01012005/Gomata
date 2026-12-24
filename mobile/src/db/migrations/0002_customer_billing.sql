CREATE TABLE `customer_payments` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`customer_id` text NOT NULL,
	`amount` real NOT NULL,
	`method` text DEFAULT 'cash' NOT NULL,
	`date` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `customer_payments_farm_updated_idx` ON `customer_payments` (`farm_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `customer_payments_customer_idx` ON `customer_payments` (`customer_id`);--> statement-breakpoint
CREATE TABLE `dairy_payments` (
	`id` text PRIMARY KEY NOT NULL,
	`farm_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`buyer` text NOT NULL,
	`period_start` text NOT NULL,
	`period_end` text NOT NULL,
	`expected` real NOT NULL,
	`received` real NOT NULL
);
--> statement-breakpoint
CREATE INDEX `dairy_payments_farm_updated_idx` ON `dairy_payments` (`farm_id`,`updated_at`);--> statement-breakpoint
ALTER TABLE `milk_customers` ADD `sessions` text DEFAULT '["morning"]' NOT NULL;--> statement-breakpoint
ALTER TABLE `milk_customers` ADD `sort_order` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `reminders` ADD `label` text;