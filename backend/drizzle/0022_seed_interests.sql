-- Interest areas at the start (decision 135); the SuperAdministrator edits them.
INSERT INTO "app"."interests" ("name", "position") VALUES
  ('myBodyID', 1),
  ('Body Cleansing Program', 2),
  ('Derma Architect', 3),
  ('eSpring', 4),
  ('Energy Program', 5),
  ('Artistry', 6),
  ('Nutrilite', 7),
  ('Home', 8)
ON CONFLICT ("name") DO NOTHING;
