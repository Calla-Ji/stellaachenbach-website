-- Blog-specific analytics, supplementing the existing (consent-gated) GA
-- setup rather than replacing it: per-post view counts and newsletter link
-- click counts. No cookies, no visitor ID, no PII — just counter logs, so
-- neither table needs the cookie-consent flow the public GA tag goes
-- through.

create table post_views (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references posts(id) on delete cascade,
  path text not null,
  referrer text,
  viewed_at timestamptz default now()
);

create table newsletter_clicks (
  id uuid primary key default gen_random_uuid(),
  send_id uuid references newsletter_sends(id) on delete cascade,
  target_url text not null,
  clicked_at timestamptz default now()
);

alter table post_views enable row level security;
alter table newsletter_clicks enable row level security;

-- Anyone can log a view (anonymous, write-only — no select policy exists for
-- the anon role, so a visitor can add a row but never read the table back).
create policy "public insert post_views" on post_views for insert
  with check (true);

create policy "admin select post_views" on post_views for select
  using (auth.jwt()->>'email' = 'contact@stellaachenbach.com');

-- No insert policy for newsletter_clicks: only the track-click Edge
-- Function writes here, using the service_role key, which bypasses RLS
-- entirely.
create policy "admin select newsletter_clicks" on newsletter_clicks for select
  using (auth.jwt()->>'email' = 'contact@stellaachenbach.com');
