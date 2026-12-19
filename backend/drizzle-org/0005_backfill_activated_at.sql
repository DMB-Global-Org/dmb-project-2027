-- Decision 114: when the account was first activated. Active and blocked accounts
-- take the time of their first "account.activate" entry in the system log. An
-- active account without such an entry (created active) gets its creation time.
-- A blocked account without the entry never was activated: it comes back as
-- pending on unblock. Pending accounts stay empty.
UPDATE "org_template"."partners" AS p
   SET "activated_at" = COALESCE(
     (SELECT min(a."at") FROM "app"."audit_log" AS a
       WHERE a."action" = 'account.activate'
         AND a."subject_account_id" = p."account_id"),
     CASE WHEN p."state" = 'ACTIVE' THEN p."created_at" END
   )
 WHERE p."state" IN ('ACTIVE', 'DEACTIVATED')
   AND p."activated_at" IS NULL;
