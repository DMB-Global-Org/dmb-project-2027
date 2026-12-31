ALTER TABLE "app"."message_texts" DROP CONSTRAINT "message_texts_kind";--> statement-breakpoint
ALTER TABLE "app"."contact_email_tokens" ADD COLUMN "purpose" text DEFAULT 'CONFIRM' NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."message_texts" ADD CONSTRAINT "message_texts_kind" CHECK ("app"."message_texts"."kind" in ('CONFIRMATION', 'INFO', 'ACCESS'));