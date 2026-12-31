CREATE TABLE "app"."contact_departures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dismissed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD COLUMN "contact_id" uuid;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD COLUMN "prefill_partner_number" text;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD COLUMN "prefill_partner_country" text;--> statement-breakpoint
ALTER TABLE "app"."contact_departures" ADD CONSTRAINT "contact_departures_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "app"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."contact_departures" ADD CONSTRAINT "contact_departures_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "app"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_departures_account_idx" ON "app"."contact_departures" USING btree ("account_id");--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "app"."contacts"("id") ON DELETE set null ON UPDATE no action;