CREATE TABLE "app"."app_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by_account_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."consent_texts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"version" integer NOT NULL,
	"content" jsonb NOT NULL,
	"created_by_account_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consent_texts_kind_version_key" UNIQUE("kind","version"),
	CONSTRAINT "consent_texts_kind" CHECK ("app"."consent_texts"."kind" in ('REGULATIONS', 'DATA_NOTICE', 'MARKETING_EMAIL', 'MARKETING_PARTNER', 'PARTNER_RULES'))
);
--> statement-breakpoint
CREATE TABLE "app"."consents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contact_id" uuid NOT NULL,
	"text_id" uuid NOT NULL,
	"channel" text NOT NULL,
	"given_at" timestamp with time zone DEFAULT now() NOT NULL,
	"withdrawn_at" timestamp with time zone,
	CONSTRAINT "consents_channel" CHECK ("app"."consents"."channel" in ('FORM_QR', 'FORM_GUEST', 'SELF_SERVICE'))
);
--> statement-breakpoint
CREATE TABLE "app"."contact_form_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "contact_form_links_code_key" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "app"."contact_interests" (
	"contact_id" uuid NOT NULL,
	"interest_id" uuid NOT NULL,
	CONSTRAINT "contact_interests_contact_id_interest_id_pk" PRIMARY KEY("contact_id","interest_id")
);
--> statement-breakpoint
CREATE TABLE "app"."contact_keys" (
	"contact_id" uuid PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"first_name" text,
	"last_name" text,
	"email" text,
	"phone" text,
	"locale" text DEFAULT 'pl' NOT NULL,
	"stage" text DEFAULT 'CONTACT' NOT NULL,
	"caretaker_account_id" uuid,
	"created_by_account_id" uuid,
	"account_id" uuid,
	"amway_customer_number" text,
	"amway_customer_country" text,
	"age_confirmed_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"anonymized_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contacts_email_key" UNIQUE("email"),
	CONSTRAINT "contacts_account_key" UNIQUE("account_id"),
	CONSTRAINT "contacts_email_lowercase" CHECK ("app"."contacts"."email" = lower("app"."contacts"."email")),
	CONSTRAINT "contacts_stage" CHECK ("app"."contacts"."stage" in ('CONTACT', 'CUSTOMER', 'PARTNER')),
	CONSTRAINT "contacts_reachable" CHECK ("app"."contacts"."anonymized_at" is not null or ("app"."contacts"."first_name" is not null and ("app"."contacts"."email" is not null or "app"."contacts"."phone" is not null))),
	CONSTRAINT "contacts_amway_number_pair" CHECK (("app"."contacts"."amway_customer_number" is null) = ("app"."contacts"."amway_customer_country" is null))
);
--> statement-breakpoint
CREATE TABLE "app"."interests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"deactivated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "interests_name_key" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "app"."partner_rule_acceptances" (
	"account_id" uuid NOT NULL,
	"text_id" uuid NOT NULL,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "partner_rule_acceptances_account_id_text_id_pk" PRIMARY KEY("account_id","text_id")
);
--> statement-breakpoint
ALTER TABLE "app"."audit_log" ADD COLUMN "subject_contact_id" uuid;--> statement-breakpoint
ALTER TABLE "app"."audit_log" ADD COLUMN "sealed" text;--> statement-breakpoint
ALTER TABLE "app"."app_settings" ADD CONSTRAINT "app_settings_updated_by_account_id_accounts_id_fk" FOREIGN KEY ("updated_by_account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."consent_texts" ADD CONSTRAINT "consent_texts_created_by_account_id_accounts_id_fk" FOREIGN KEY ("created_by_account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."consents" ADD CONSTRAINT "consents_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "app"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."consents" ADD CONSTRAINT "consents_text_id_consent_texts_id_fk" FOREIGN KEY ("text_id") REFERENCES "app"."consent_texts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."contact_form_links" ADD CONSTRAINT "contact_form_links_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "app"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."contact_interests" ADD CONSTRAINT "contact_interests_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "app"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."contact_interests" ADD CONSTRAINT "contact_interests_interest_id_interests_id_fk" FOREIGN KEY ("interest_id") REFERENCES "app"."interests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."contact_keys" ADD CONSTRAINT "contact_keys_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "app"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."contacts" ADD CONSTRAINT "contacts_caretaker_account_id_accounts_id_fk" FOREIGN KEY ("caretaker_account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."contacts" ADD CONSTRAINT "contacts_created_by_account_id_accounts_id_fk" FOREIGN KEY ("created_by_account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."contacts" ADD CONSTRAINT "contacts_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."partner_rule_acceptances" ADD CONSTRAINT "partner_rule_acceptances_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "app"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."partner_rule_acceptances" ADD CONSTRAINT "partner_rule_acceptances_text_id_consent_texts_id_fk" FOREIGN KEY ("text_id") REFERENCES "app"."consent_texts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consents_contact_idx" ON "app"."consents" USING btree ("contact_id");--> statement-breakpoint
CREATE UNIQUE INDEX "contact_form_links_active_key" ON "app"."contact_form_links" USING btree ("account_id") WHERE "app"."contact_form_links"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "contacts_caretaker_idx" ON "app"."contacts" USING btree ("caretaker_account_id");--> statement-breakpoint
CREATE INDEX "contacts_phone_idx" ON "app"."contacts" USING btree ("phone");