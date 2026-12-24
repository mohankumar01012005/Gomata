CREATE TYPE "public"."milk_buyer" AS ENUM('dairy', 'doodhiya');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('upi', 'cash');--> statement-breakpoint
CREATE TABLE "customer_payments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"customer_id" uuid NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"method" "payment_method" DEFAULT 'cash' NOT NULL,
	"date" date NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dairy_payments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"farm_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"buyer" "milk_buyer" NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"expected" numeric(12, 2) NOT NULL,
	"received" numeric(12, 2) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "milk_customers" ADD COLUMN "sessions" jsonb DEFAULT '["morning"]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "milk_customers" ADD COLUMN "sort_order" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "reminders" ADD COLUMN "label" text;--> statement-breakpoint
ALTER TABLE "customer_payments" ADD CONSTRAINT "customer_payments_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_payments" ADD CONSTRAINT "customer_payments_customer_id_milk_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."milk_customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dairy_payments" ADD CONSTRAINT "dairy_payments_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customer_payments_farm_updated_idx" ON "customer_payments" USING btree ("farm_id","updated_at");--> statement-breakpoint
CREATE INDEX "customer_payments_customer_idx" ON "customer_payments" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "dairy_payments_farm_updated_idx" ON "dairy_payments" USING btree ("farm_id","updated_at");