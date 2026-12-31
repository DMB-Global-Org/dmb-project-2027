ALTER TABLE "app"."contact_form_notices" DROP CONSTRAINT "contact_form_notices_kind";--> statement-breakpoint
ALTER TABLE "app"."message_texts" DROP CONSTRAINT "message_texts_kind";--> statement-breakpoint
ALTER TABLE "app"."contact_email_tokens" ADD COLUMN "change" jsonb;--> statement-breakpoint
ALTER TABLE "app"."contact_form_notices" ADD CONSTRAINT "contact_form_notices_kind" CHECK ("app"."contact_form_notices"."kind" in ('ALREADY_KNOWN', 'ALREADY_PARTNER', 'SELF_DELETED', 'CHANGED_TO_YOU'));--> statement-breakpoint
ALTER TABLE "app"."message_texts" ADD CONSTRAINT "message_texts_kind" CHECK ("app"."message_texts"."kind" in ('CONFIRMATION', 'INFO', 'ACCESS', 'CARETAKER_CHANGE'));