CREATE TABLE "app"."contact_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contact_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"happened_on" date NOT NULL,
	"partner_account_id" uuid NOT NULL,
	"test_consent" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_events_kind" CHECK ("app"."contact_events"."kind" in ('BOM', 'POM', 'QMRA')),
	CONSTRAINT "contact_events_test_consent" CHECK ("app"."contact_events"."kind" = 'QMRA' or not "app"."contact_events"."test_consent")
);
--> statement-breakpoint
ALTER TABLE "app"."contact_events" ADD CONSTRAINT "contact_events_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "app"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."contact_events" ADD CONSTRAINT "contact_events_partner_account_id_accounts_id_fk" FOREIGN KEY ("partner_account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_events_contact_idx" ON "app"."contact_events" USING btree ("contact_id");