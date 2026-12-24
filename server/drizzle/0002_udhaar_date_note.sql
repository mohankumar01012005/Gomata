ALTER TABLE "udhaar" ADD COLUMN "date" date DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "udhaar" ADD COLUMN "note" text;