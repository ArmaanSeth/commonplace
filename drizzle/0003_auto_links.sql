ALTER TABLE "word_links" ADD COLUMN "hidden" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "words" ADD COLUMN "related" jsonb;--> statement-breakpoint
ALTER TABLE "words" ADD COLUMN "related_checked_at" timestamp with time zone;