-- Extra subscriber fields matching what Paragraph's own export actually
-- captured, for the one-time CSV migration and manual entry — only the
-- two columns with real data in that export. `paid` and `utm` were empty
-- or always-false across every one of the 251 rows (features never used),
-- and `receivesNewsletter` is redundant with the existing `status` column.
alter table subscribers add column if not exists name text;
alter table subscribers add column if not exists wallet_address text
  check (wallet_address is null or wallet_address ~ '^0x[a-fA-F0-9]{40}$');
