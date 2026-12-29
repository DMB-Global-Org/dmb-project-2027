ALTER TABLE "app"."totp_secrets" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "app"."totp_secrets" ADD COLUMN "last_used_at" timestamp with time zone;