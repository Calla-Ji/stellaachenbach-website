-- Fixes a bug: the admin's Unsubscribe/Reactivate action and the Paragraph
-- CSV importer both write to `unsubscribed_at`, but that column was never
-- actually part of the original schema (0001_init.sql only has
-- consent_at/confirmed_at/created_at) — every unsubscribe attempt and every
-- CSV import failed with "Could not find the 'unsubscribed_at' column".
alter table subscribers add column if not exists unsubscribed_at timestamptz;
