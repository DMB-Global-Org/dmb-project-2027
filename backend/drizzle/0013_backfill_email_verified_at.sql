-- Decision 116: an account that already has a password was reached through a
-- link sent to its address, so its e-mail counts as verified.
UPDATE "app"."accounts"
SET "email_verified_at" = now()
WHERE "password_hash" IS NOT NULL AND "email_verified_at" IS NULL;
