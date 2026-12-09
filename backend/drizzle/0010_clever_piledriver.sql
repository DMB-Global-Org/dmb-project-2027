CREATE TABLE "app"."import_waiting" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_schema" text NOT NULL,
	"anchor_account_id" uuid NOT NULL,
	"imported_by" uuid NOT NULL,
	"partner_number" text NOT NULL,
	"partner_country" text NOT NULL,
	"first_name" text,
	"last_name" text,
	"phone" text,
	"reason" text NOT NULL,
	"fallback_recommender_id" uuid NOT NULL,
	"wanted_sponsor_number" text,
	"wanted_sponsor_country" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"consumed_at" timestamp with time zone,
	"consumed_account_id" uuid,
	"discarded_at" timestamp with time zone,
	CONSTRAINT "import_waiting_reason" CHECK ("app"."import_waiting"."reason" in ('email_missing', 'email_taken')),
	CONSTRAINT "import_waiting_single_end" CHECK ("app"."import_waiting"."consumed_at" is null or "app"."import_waiting"."discarded_at" is null)
);
--> statement-breakpoint
CREATE TABLE "app"."pending_placements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_schema" text NOT NULL,
	"account_id" uuid NOT NULL,
	"wanted_sponsor_number" text NOT NULL,
	"wanted_sponsor_country" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."invitations" DROP CONSTRAINT "invitations_has_recipient";--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD COLUMN "waiting_id" uuid;--> statement-breakpoint
ALTER TABLE "app"."import_waiting" ADD CONSTRAINT "import_waiting_org_schema_org_schemas_name_fk" FOREIGN KEY ("org_schema") REFERENCES "app"."org_schemas"("name") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."import_waiting" ADD CONSTRAINT "import_waiting_anchor_account_id_accounts_id_fk" FOREIGN KEY ("anchor_account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."import_waiting" ADD CONSTRAINT "import_waiting_imported_by_accounts_id_fk" FOREIGN KEY ("imported_by") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."import_waiting" ADD CONSTRAINT "import_waiting_fallback_recommender_id_accounts_id_fk" FOREIGN KEY ("fallback_recommender_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."import_waiting" ADD CONSTRAINT "import_waiting_consumed_account_id_accounts_id_fk" FOREIGN KEY ("consumed_account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."pending_placements" ADD CONSTRAINT "pending_placements_org_schema_org_schemas_name_fk" FOREIGN KEY ("org_schema") REFERENCES "app"."org_schemas"("name") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."pending_placements" ADD CONSTRAINT "pending_placements_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "import_waiting_org_idx" ON "app"."import_waiting" USING btree ("org_schema","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "import_waiting_open_number_key" ON "app"."import_waiting" USING btree ("partner_country","partner_number") WHERE "app"."import_waiting"."consumed_at" is null and "app"."import_waiting"."discarded_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "pending_placements_account_key" ON "app"."pending_placements" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "pending_placements_sponsor_idx" ON "app"."pending_placements" USING btree ("org_schema","wanted_sponsor_country","wanted_sponsor_number");--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_waiting_id_import_waiting_id_fk" FOREIGN KEY ("waiting_id") REFERENCES "app"."import_waiting"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_has_recipient" CHECK ("app"."invitations"."recipient_email" is not null or "app"."invitations"."recipient_phone" is not null or "app"."invitations"."waiting_id" is not null);