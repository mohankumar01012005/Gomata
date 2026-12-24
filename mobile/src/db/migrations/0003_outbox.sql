CREATE TABLE `outbox` (
	`table_name` text NOT NULL,
	`row_id` text NOT NULL,
	`farm_id` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`table_name`, `row_id`)
);
--> statement-breakpoint
CREATE INDEX `outbox_farm_idx` ON `outbox` (`farm_id`,`table_name`);--> statement-breakpoint
CREATE TRIGGER `outbox_animals_new` AFTER INSERT ON `animals`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('animals', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_animals_edit` AFTER UPDATE ON `animals`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('animals', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'animals', id, farm_id, updated_at FROM `animals`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');--> statement-breakpoint
CREATE TRIGGER `outbox_feed_types_new` AFTER INSERT ON `feed_types`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('feed_types', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_feed_types_edit` AFTER UPDATE ON `feed_types`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('feed_types', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'feed_types', id, farm_id, updated_at FROM `feed_types`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');--> statement-breakpoint
CREATE TRIGGER `outbox_milk_customers_new` AFTER INSERT ON `milk_customers`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('milk_customers', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_milk_customers_edit` AFTER UPDATE ON `milk_customers`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('milk_customers', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'milk_customers', id, farm_id, updated_at FROM `milk_customers`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');--> statement-breakpoint
CREATE TRIGGER `outbox_milk_entries_new` AFTER INSERT ON `milk_entries`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('milk_entries', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_milk_entries_edit` AFTER UPDATE ON `milk_entries`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('milk_entries', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'milk_entries', id, farm_id, updated_at FROM `milk_entries`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');--> statement-breakpoint
CREATE TRIGGER `outbox_feed_plans_new` AFTER INSERT ON `feed_plans`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('feed_plans', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_feed_plans_edit` AFTER UPDATE ON `feed_plans`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('feed_plans', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'feed_plans', id, farm_id, updated_at FROM `feed_plans`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');--> statement-breakpoint
CREATE TRIGGER `outbox_feed_stock_txns_new` AFTER INSERT ON `feed_stock_txns`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('feed_stock_txns', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_feed_stock_txns_edit` AFTER UPDATE ON `feed_stock_txns`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('feed_stock_txns', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'feed_stock_txns', id, farm_id, updated_at FROM `feed_stock_txns`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');--> statement-breakpoint
CREATE TRIGGER `outbox_milk_deliveries_new` AFTER INSERT ON `milk_deliveries`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('milk_deliveries', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_milk_deliveries_edit` AFTER UPDATE ON `milk_deliveries`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('milk_deliveries', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'milk_deliveries', id, farm_id, updated_at FROM `milk_deliveries`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');--> statement-breakpoint
CREATE TRIGGER `outbox_customer_payments_new` AFTER INSERT ON `customer_payments`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('customer_payments', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_customer_payments_edit` AFTER UPDATE ON `customer_payments`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('customer_payments', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'customer_payments', id, farm_id, updated_at FROM `customer_payments`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');--> statement-breakpoint
CREATE TRIGGER `outbox_bills_new` AFTER INSERT ON `bills`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('bills', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_bills_edit` AFTER UPDATE ON `bills`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('bills', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'bills', id, farm_id, updated_at FROM `bills`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');--> statement-breakpoint
CREATE TRIGGER `outbox_dairy_payments_new` AFTER INSERT ON `dairy_payments`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('dairy_payments', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_dairy_payments_edit` AFTER UPDATE ON `dairy_payments`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('dairy_payments', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'dairy_payments', id, farm_id, updated_at FROM `dairy_payments`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');--> statement-breakpoint
CREATE TRIGGER `outbox_transactions_new` AFTER INSERT ON `transactions`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('transactions', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_transactions_edit` AFTER UPDATE ON `transactions`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('transactions', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'transactions', id, farm_id, updated_at FROM `transactions`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');--> statement-breakpoint
CREATE TRIGGER `outbox_udhaar_new` AFTER INSERT ON `udhaar`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('udhaar', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_udhaar_edit` AFTER UPDATE ON `udhaar`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('udhaar', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'udhaar', id, farm_id, updated_at FROM `udhaar`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');--> statement-breakpoint
CREATE TRIGGER `outbox_breeding_events_new` AFTER INSERT ON `breeding_events`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('breeding_events', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_breeding_events_edit` AFTER UPDATE ON `breeding_events`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('breeding_events', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'breeding_events', id, farm_id, updated_at FROM `breeding_events`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');--> statement-breakpoint
CREATE TRIGGER `outbox_health_events_new` AFTER INSERT ON `health_events`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('health_events', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_health_events_edit` AFTER UPDATE ON `health_events`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('health_events', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'health_events', id, farm_id, updated_at FROM `health_events`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');--> statement-breakpoint
CREATE TRIGGER `outbox_reminders_new` AFTER INSERT ON `reminders`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('reminders', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_reminders_edit` AFTER UPDATE ON `reminders`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('reminders', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'reminders', id, farm_id, updated_at FROM `reminders`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');--> statement-breakpoint
CREATE TRIGGER `outbox_listings_new` AFTER INSERT ON `listings`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('listings', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_listings_edit` AFTER UPDATE ON `listings`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('listings', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'listings', id, farm_id, updated_at FROM `listings`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');--> statement-breakpoint
CREATE TRIGGER `outbox_listing_media_new` AFTER INSERT ON `listing_media`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('listing_media', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
CREATE TRIGGER `outbox_listing_media_edit` AFTER UPDATE ON `listing_media`
WHEN NOT EXISTS (SELECT 1 FROM kv WHERE key = 'sync.applying')
BEGIN
  INSERT OR REPLACE INTO outbox (table_name, row_id, farm_id, updated_at)
  VALUES ('listing_media', NEW.id, NEW.farm_id, NEW.updated_at);
END;--> statement-breakpoint
INSERT INTO outbox (table_name, row_id, farm_id, updated_at)
SELECT 'listing_media', id, farm_id, updated_at FROM `listing_media`
WHERE updated_at > coalesce((SELECT value FROM kv WHERE key = 'sync.last_pushed_at'), '');
