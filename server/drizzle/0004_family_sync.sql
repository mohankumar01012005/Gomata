CREATE SEQUENCE "public"."sync_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "farm_invites" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"seq" bigint DEFAULT nextval('sync_seq') NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"code" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"accepted_by" uuid
);
--> statement-breakpoint
DROP INDEX "animals_farm_updated_idx";--> statement-breakpoint
DROP INDEX "bills_farm_updated_idx";--> statement-breakpoint
DROP INDEX "breeding_events_farm_updated_idx";--> statement-breakpoint
DROP INDEX "customer_payments_farm_updated_idx";--> statement-breakpoint
DROP INDEX "dairy_payments_farm_updated_idx";--> statement-breakpoint
DROP INDEX "farm_members_farm_updated_idx";--> statement-breakpoint
DROP INDEX "feed_plans_farm_updated_idx";--> statement-breakpoint
DROP INDEX "feed_stock_txns_farm_updated_idx";--> statement-breakpoint
DROP INDEX "feed_types_farm_updated_idx";--> statement-breakpoint
DROP INDEX "health_events_farm_updated_idx";--> statement-breakpoint
DROP INDEX "listing_media_farm_updated_idx";--> statement-breakpoint
DROP INDEX "listings_farm_updated_idx";--> statement-breakpoint
DROP INDEX "milk_customers_farm_updated_idx";--> statement-breakpoint
DROP INDEX "milk_deliveries_farm_updated_idx";--> statement-breakpoint
DROP INDEX "milk_entries_farm_updated_idx";--> statement-breakpoint
DROP INDEX "reminders_farm_updated_idx";--> statement-breakpoint
DROP INDEX "transactions_farm_updated_idx";--> statement-breakpoint
DROP INDEX "udhaar_farm_updated_idx";--> statement-breakpoint
ALTER TABLE "animals" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "bills" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "breeding_events" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "customer_payments" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "dairy_payments" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "farm_members" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "farms" ADD COLUMN "phone" text;--> statement-breakpoint
ALTER TABLE "farms" ADD COLUMN "upi_id" text;--> statement-breakpoint
ALTER TABLE "feed_plans" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "feed_stock_txns" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "feed_types" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "health_events" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "listing_media" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "milk_customers" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "milk_deliveries" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "milk_entries" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "reminders" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "udhaar" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "farm_invites" ADD CONSTRAINT "farm_invites_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "farm_invites" ADD CONSTRAINT "farm_invites_accepted_by_users_id_fk" FOREIGN KEY ("accepted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "farm_invites_code_uq" ON "farm_invites" USING btree ("code");--> statement-breakpoint
CREATE INDEX "farm_invites_farm_seq_idx" ON "farm_invites" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "animals_farm_seq_idx" ON "animals" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "bills_farm_seq_idx" ON "bills" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "breeding_events_farm_seq_idx" ON "breeding_events" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "customer_payments_farm_seq_idx" ON "customer_payments" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "dairy_payments_farm_seq_idx" ON "dairy_payments" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "farm_members_farm_seq_idx" ON "farm_members" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "feed_plans_farm_seq_idx" ON "feed_plans" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "feed_stock_txns_farm_seq_idx" ON "feed_stock_txns" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "feed_types_farm_seq_idx" ON "feed_types" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "health_events_farm_seq_idx" ON "health_events" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "listing_media_farm_seq_idx" ON "listing_media" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "listings_farm_seq_idx" ON "listings" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "milk_customers_farm_seq_idx" ON "milk_customers" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "milk_deliveries_farm_seq_idx" ON "milk_deliveries" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "milk_entries_farm_seq_idx" ON "milk_entries" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "reminders_farm_seq_idx" ON "reminders" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "transactions_farm_seq_idx" ON "transactions" USING btree ("farm_id","seq");--> statement-breakpoint
CREATE INDEX "udhaar_farm_seq_idx" ON "udhaar" USING btree ("farm_id","seq");