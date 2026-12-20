-- Decision 122: "Jest Administratorem" is a flag, not a role. Former
-- Administrators keep their rights through the flag; their qualification
-- becomes GENERAL until the owner sets the right one.
UPDATE "org_template"."partners"
   SET "is_administrator" = true,
       "role" = 'GENERAL'
 WHERE "role" = 'ADMINISTRATOR';
