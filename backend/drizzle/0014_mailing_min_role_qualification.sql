-- Decision 122: Administrator and SuperAdministrator are no longer roles.
-- Past mailings that used them as the lowest recipient role read as GENERAL
-- ("everybody"), which is what they meant for the recipients.
UPDATE "app"."mailings"
   SET "min_role" = 'GENERAL'
 WHERE "min_role" IN ('ADMINISTRATOR', 'SUPER_ADMINISTRATOR');
