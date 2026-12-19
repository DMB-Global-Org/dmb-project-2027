CREATE TABLE "app"."email_verification_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"purpose" text NOT NULL,
	"token_hash" text NOT NULL,
	"email" text NOT NULL,
	"code_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"verified_at" timestamp with time zone,
	"consumed_at" timestamp with time zone,
	"replaced_at" timestamp with time zone,
	CONSTRAINT "email_verification_codes_purpose" CHECK ("app"."email_verification_codes"."purpose" in ('SETUP', 'REGISTER'))
);
--> statement-breakpoint
ALTER TABLE "app"."accounts" ADD COLUMN "email_verified_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "email_verification_codes_token_created_idx" ON "app"."email_verification_codes" USING btree ("token_hash","created_at");