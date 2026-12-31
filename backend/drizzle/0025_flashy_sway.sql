CREATE TABLE "app"."contact_form_notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"contact_id" uuid,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_form_notices_kind" CHECK ("app"."contact_form_notices"."kind" in ('ALREADY_KNOWN', 'ALREADY_PARTNER'))
);
--> statement-breakpoint
ALTER TABLE "app"."contact_form_notices" ADD CONSTRAINT "contact_form_notices_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "app"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."contact_form_notices" ADD CONSTRAINT "contact_form_notices_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "app"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_form_notices_account_idx" ON "app"."contact_form_notices" USING btree ("account_id");