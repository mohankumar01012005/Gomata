CREATE TABLE "app_errors" (
	"id" text PRIMARY KEY NOT NULL,
	"version" text NOT NULL,
	"message" text NOT NULL,
	"stack" text NOT NULL,
	"page" text NOT NULL,
	"fatal" boolean NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"first_seen" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_usage" (
	"day" date NOT NULL,
	"name" text NOT NULL,
	"version" text NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "app_usage_day_name_version_pk" PRIMARY KEY("day","name","version")
);
