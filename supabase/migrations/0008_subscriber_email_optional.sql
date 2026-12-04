-- Ethermail-style wallet-only subscribers (no email at all) are real — 19 of
-- the 251 rows in the Paragraph export were exactly this, and the importer
-- was silently dropping every one of them since email was required. Email
-- stays unique when present (multiple NULLs don't count as duplicates under
-- a unique index, so this doesn't need any special-casing), but at least
-- one of email/wallet_address must be given — enforced here at the DB level
-- so this isn't just a client-side convention the app could get wrong.
alter table subscribers alter column email drop not null;
alter table subscribers add constraint subscribers_email_or_wallet_check
  check (email is not null or wallet_address is not null);
