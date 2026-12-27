CREATE TABLE "word_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"word_a" uuid NOT NULL,
	"word_b" uuid NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "word_links" ADD CONSTRAINT "word_links_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "word_links" ADD CONSTRAINT "word_links_word_a_words_id_fk" FOREIGN KEY ("word_a") REFERENCES "public"."words"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "word_links" ADD CONSTRAINT "word_links_word_b_words_id_fk" FOREIGN KEY ("word_b") REFERENCES "public"."words"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "word_links_pair_idx" ON "word_links" USING btree ("user_id","word_a","word_b");