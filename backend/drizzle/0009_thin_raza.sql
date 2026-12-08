CREATE TABLE "app"."account_setup_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_by_account_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "account_setup_tokens_token_hash_key" UNIQUE("token_hash"),
	CONSTRAINT "account_setup_tokens_single_end" CHECK ("app"."account_setup_tokens"."consumed_at" is null or "app"."account_setup_tokens"."revoked_at" is null)
);
--> statement-breakpoint
ALTER TABLE "app"."account_setup_tokens" ADD CONSTRAINT "account_setup_tokens_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."account_setup_tokens" ADD CONSTRAINT "account_setup_tokens_created_by_account_id_accounts_id_fk" FOREIGN KEY ("created_by_account_id") REFERENCES "app"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_setup_tokens_account_created_idx" ON "app"."account_setup_tokens" USING btree ("account_id","created_at");