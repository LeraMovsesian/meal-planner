ALTER TABLE "stores" ADD COLUMN "price_source" text DEFAULT 'multiplier' NOT NULL;--> statement-breakpoint
ALTER TABLE "stores" ADD COLUMN "note" text DEFAULT '' NOT NULL;