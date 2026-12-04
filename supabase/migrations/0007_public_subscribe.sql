-- Lets the public subscribe form (anon key, no auth) insert its own row —
-- but only ever a pending, unconfirmed, non-unsubscribed one. There's no
-- confirmation-email flow yet (that's the Resend/newsletter work, still
-- "Soon"), so this is a DB-level guarantee that a public request can't mark
-- itself active/confirmed directly, whatever it sends in the request body.
-- No select/update/delete grant — the public can create a row, not read or
-- change the list.
create policy "public can create a pending subscription" on subscribers for insert
  with check (status = 'pending' and confirmed_at is null and unsubscribed_at is null);
