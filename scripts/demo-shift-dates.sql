-- Demo reset, last step (docs/DEMO.id.md). `live` was just reset from `seed`, so every date is exactly as on the
-- snapshot day (:seeded_on, GitHub variable DEMO_SEEDED_ON). Shifting by (today − that day) keeps the seeded mix
-- ("expires in 30 days", "expired last week", …) relative to today. Stateless: the branch is fresh every night.
\set ON_ERROR_STOP on
BEGIN;
UPDATE documents SET
  expires_at = expires_at + (current_date - :'seeded_on'::date),
  issued_at  = issued_at  + (current_date - :'seeded_on'::date);
DELETE FROM sessions; -- the seeding session from the snapshot
COMMIT;
