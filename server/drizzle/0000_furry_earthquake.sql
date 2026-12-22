CREATE TYPE "public"."animal_status" AS ENUM('milking', 'dry', 'pregnant', 'calf', 'sold', 'dead');--> statement-breakpoint
CREATE TYPE "public"."bill_status" AS ENUM('draft', 'sent', 'partial', 'paid');--> statement-breakpoint
CREATE TYPE "public"."breeding_type" AS ENUM('heat', 'ai', 'pd', 'calving', 'dry_off');--> statement-breakpoint
CREATE TYPE "public"."farm_role" AS ENUM('owner', 'member', 'staff');--> statement-breakpoint
CREATE TYPE "public"."feed_txn_type" AS ENUM('purchase', 'consume', 'adjust');--> statement-breakpoint
CREATE TYPE "public"."health_type" AS ENUM('vaccination', 'deworming', 'treatment');--> statement-breakpoint
CREATE TYPE "public"."language" AS ENUM('en', 'hi', 'te', 'ta', 'kn');--> statement-breakpoint
CREATE TYPE "public"."listing_status" AS ENUM('active', 'sold', 'removed');--> statement-breakpoint
CREATE TYPE "public"."listing_type" AS ENUM('general', 'verified');--> statement-breakpoint
CREATE TYPE "public"."media_type" AS ENUM('photo', 'video');--> statement-breakpoint
CREATE TYPE "public"."milk_destination" AS ENUM('dairy', 'doodhiya', 'household', 'home');--> statement-breakpoint
CREATE TYPE "public"."milk_session" AS ENUM('morning', 'evening');--> statement-breakpoint
CREATE TYPE "public"."species" AS ENUM('cow', 'buffalo', 'goat', 'sheep');--> statement-breakpoint
CREATE TYPE "public"."txn_type" AS ENUM('income', 'expense');--> statement-breakpoint
CREATE TYPE "public"."udhaar_direction" AS ENUM('given', 'taken');--> statement-breakpoint
CREATE TABLE "animals" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"species" "species" NOT NULL,
	"name" text,
	"breed" text,
	"tag_no" text,
	"birth_date" date,
	"photo_url" text,
	"status" "animal_status" DEFAULT 'milking' NOT NULL,
	"mother_id" uuid,
	"purchase_price" numeric(12, 2),
	"purchase_date" date
);
--> statement-breakpoint
CREATE TABLE "bills" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"customer_id" uuid NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"total" numeric(12, 2) NOT NULL,
	"paid" numeric(12, 2) DEFAULT '0' NOT NULL,
	"status" "bill_status" DEFAULT 'draft' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "breeding_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"animal_id" uuid NOT NULL,
	"type" "breeding_type" NOT NULL,
	"date" date NOT NULL,
	"bull_or_semen" text,
	"result" text,
	"expected_date" date
);
--> statement-breakpoint
CREATE TABLE "farm_members" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"user_id" uuid NOT NULL,
	"role" "farm_role" DEFAULT 'member' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "farms" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"name" text NOT NULL,
	"village" text,
	"district" text,
	"state" text,
	"owner_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "feed_plans" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"feed_type_id" uuid NOT NULL,
	"animal_id" uuid,
	"group_status" "animal_status",
	"qty_per_day" numeric(10, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feed_stock_txns" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"feed_type_id" uuid NOT NULL,
	"type" "feed_txn_type" NOT NULL,
	"qty" numeric(10, 2) NOT NULL,
	"amount" numeric(12, 2),
	"date" date NOT NULL,
	"shop_name" text,
	"paid" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feed_types" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"name" text NOT NULL,
	"unit" text DEFAULT 'kg' NOT NULL,
	"price_per_unit" numeric(12, 2)
);
--> statement-breakpoint
CREATE TABLE "health_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"animal_id" uuid NOT NULL,
	"type" "health_type" NOT NULL,
	"name" text NOT NULL,
	"date" date NOT NULL,
	"next_due_date" date,
	"cost" numeric(12, 2),
	"vet_name" text,
	"withdrawal_until" date
);
--> statement-breakpoint
CREATE TABLE "listing_media" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"listing_id" uuid NOT NULL,
	"url" text NOT NULL,
	"type" "media_type" DEFAULT 'photo' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listings" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"animal_id" uuid,
	"species" "species" NOT NULL,
	"price" numeric(12, 2) NOT NULL,
	"location" text,
	"description" text,
	"listing_type" "listing_type" DEFAULT 'general' NOT NULL,
	"verified_at" timestamp with time zone,
	"status" "listing_status" DEFAULT 'active' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "milk_customers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"name" text NOT NULL,
	"phone" text,
	"default_litres" numeric(10, 2),
	"rate" numeric(12, 2),
	"advance_balance" numeric(12, 2) DEFAULT '0' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "milk_deliveries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"customer_id" uuid NOT NULL,
	"date" date NOT NULL,
	"session" "milk_session" NOT NULL,
	"litres" numeric(10, 2) NOT NULL,
	"rate" numeric(12, 2),
	"skipped" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "milk_entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"animal_id" uuid,
	"date" date NOT NULL,
	"session" "milk_session" NOT NULL,
	"litres" numeric(10, 2) NOT NULL,
	"fat" numeric(4, 2),
	"snf" numeric(4, 2),
	"rate" numeric(12, 2),
	"destination" "milk_destination" DEFAULT 'dairy' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reminders" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"type" text NOT NULL,
	"ref_id" uuid,
	"due_date" date NOT NULL,
	"done" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"type" "txn_type" NOT NULL,
	"category" text NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"date" date NOT NULL,
	"animal_id" uuid,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "udhaar" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"person_name" text NOT NULL,
	"phone" text,
	"direction" "udhaar_direction" NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"settled" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid,
	"phone" text NOT NULL,
	"name" text,
	"language" "language" DEFAULT 'en' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "animals" ADD CONSTRAINT "animals_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "animals" ADD CONSTRAINT "animals_mother_id_animals_id_fk" FOREIGN KEY ("mother_id") REFERENCES "public"."animals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_customer_id_milk_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."milk_customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "breeding_events" ADD CONSTRAINT "breeding_events_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "breeding_events" ADD CONSTRAINT "breeding_events_animal_id_animals_id_fk" FOREIGN KEY ("animal_id") REFERENCES "public"."animals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "farm_members" ADD CONSTRAINT "farm_members_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "farm_members" ADD CONSTRAINT "farm_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "farms" ADD CONSTRAINT "farms_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_plans" ADD CONSTRAINT "feed_plans_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_plans" ADD CONSTRAINT "feed_plans_feed_type_id_feed_types_id_fk" FOREIGN KEY ("feed_type_id") REFERENCES "public"."feed_types"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_plans" ADD CONSTRAINT "feed_plans_animal_id_animals_id_fk" FOREIGN KEY ("animal_id") REFERENCES "public"."animals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_stock_txns" ADD CONSTRAINT "feed_stock_txns_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_stock_txns" ADD CONSTRAINT "feed_stock_txns_feed_type_id_feed_types_id_fk" FOREIGN KEY ("feed_type_id") REFERENCES "public"."feed_types"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_types" ADD CONSTRAINT "feed_types_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "health_events" ADD CONSTRAINT "health_events_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "health_events" ADD CONSTRAINT "health_events_animal_id_animals_id_fk" FOREIGN KEY ("animal_id") REFERENCES "public"."animals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_media" ADD CONSTRAINT "listing_media_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_media" ADD CONSTRAINT "listing_media_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_animal_id_animals_id_fk" FOREIGN KEY ("animal_id") REFERENCES "public"."animals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milk_customers" ADD CONSTRAINT "milk_customers_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milk_deliveries" ADD CONSTRAINT "milk_deliveries_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milk_deliveries" ADD CONSTRAINT "milk_deliveries_customer_id_milk_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."milk_customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milk_entries" ADD CONSTRAINT "milk_entries_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milk_entries" ADD CONSTRAINT "milk_entries_animal_id_animals_id_fk" FOREIGN KEY ("animal_id") REFERENCES "public"."animals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_animal_id_animals_id_fk" FOREIGN KEY ("animal_id") REFERENCES "public"."animals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "udhaar" ADD CONSTRAINT "udhaar_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "animals_farm_updated_idx" ON "animals" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE INDEX "animals_farm_tag_idx" ON "animals" USING btree ("farm_id","tag_no");--> statement-breakpoint
CREATE INDEX "bills_farm_updated_idx" ON "bills" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE INDEX "bills_customer_idx" ON "bills" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "breeding_events_farm_updated_idx" ON "breeding_events" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE INDEX "breeding_events_animal_idx" ON "breeding_events" USING btree ("animal_id");--> statement-breakpoint
CREATE INDEX "farm_members_farm_updated_idx" ON "farm_members" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "farm_members_farm_user_uq" ON "farm_members" USING btree ("farm_id","user_id");--> statement-breakpoint
CREATE INDEX "farm_members_user_idx" ON "farm_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "farms_farm_updated_idx" ON "farms" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE INDEX "feed_plans_farm_updated_idx" ON "feed_plans" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE INDEX "feed_plans_feed_type_idx" ON "feed_plans" USING btree ("feed_type_id");--> statement-breakpoint
CREATE INDEX "feed_stock_txns_farm_updated_idx" ON "feed_stock_txns" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE INDEX "feed_stock_txns_feed_type_idx" ON "feed_stock_txns" USING btree ("feed_type_id");--> statement-breakpoint
CREATE INDEX "feed_types_farm_updated_idx" ON "feed_types" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE INDEX "health_events_farm_updated_idx" ON "health_events" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE INDEX "health_events_animal_idx" ON "health_events" USING btree ("animal_id");--> statement-breakpoint
CREATE INDEX "listing_media_farm_updated_idx" ON "listing_media" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE INDEX "listing_media_listing_idx" ON "listing_media" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "listings_farm_updated_idx" ON "listings" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE INDEX "listings_status_species_idx" ON "listings" USING btree ("status","species");--> statement-breakpoint
CREATE INDEX "milk_customers_farm_updated_idx" ON "milk_customers" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE INDEX "milk_deliveries_farm_updated_idx" ON "milk_deliveries" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE INDEX "milk_deliveries_customer_date_idx" ON "milk_deliveries" USING btree ("customer_id","date");--> statement-breakpoint
CREATE INDEX "milk_entries_farm_updated_idx" ON "milk_entries" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE INDEX "milk_entries_farm_date_idx" ON "milk_entries" USING btree ("farm_id","date");--> statement-breakpoint
CREATE INDEX "milk_entries_animal_idx" ON "milk_entries" USING btree ("animal_id");--> statement-breakpoint
CREATE INDEX "reminders_farm_updated_idx" ON "reminders" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE INDEX "reminders_farm_due_idx" ON "reminders" USING btree ("farm_id","due_date") WHERE "reminders"."done" = false;--> statement-breakpoint
CREATE INDEX "transactions_farm_updated_idx" ON "transactions" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE INDEX "transactions_farm_date_idx" ON "transactions" USING btree ("farm_id","date");--> statement-breakpoint
CREATE INDEX "udhaar_farm_updated_idx" ON "udhaar" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "users_phone_uq" ON "users" USING btree ("phone");--> statement-breakpoint
CREATE INDEX "users_farm_updated_idx" ON "users" USING btree ("farm_id","updated_at");