CREATE TABLE "app"."contact_email_tokens" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"contact_id" uuid NOT NULL,
	"email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."message_texts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"version" integer NOT NULL,
	"content" jsonb NOT NULL,
	"created_by_account_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "message_texts_kind_version_key" UNIQUE("kind","version"),
	CONSTRAINT "message_texts_kind" CHECK ("app"."message_texts"."kind" in ('CONFIRMATION', 'INFO'))
);
--> statement-breakpoint
ALTER TABLE "app"."contact_email_tokens" ADD CONSTRAINT "contact_email_tokens_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "app"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."message_texts" ADD CONSTRAINT "message_texts_created_by_account_id_accounts_id_fk" FOREIGN KEY ("created_by_account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_email_tokens_contact_idx" ON "app"."contact_email_tokens" USING btree ("contact_id");