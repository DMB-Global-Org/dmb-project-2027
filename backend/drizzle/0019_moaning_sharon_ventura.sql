CREATE TABLE "app"."totp_secrets" (
	"account_id" uuid PRIMARY KEY NOT NULL,
	"secret" text,
	"confirmed_at" timestamp with time zone,
	"last_used_step" bigint,
	"pending_secret" text,
	"pending_expires_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "app"."totp_secrets" ADD CONSTRAINT "totp_secrets_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "app"."accounts"("id") ON DELETE cascade ON UPDATE no action;