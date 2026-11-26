-- Own-blog backend: posts, subscribers, newsletter sending, and the
-- post-images storage bucket. Admin access is locked to a single email
-- (contact@stellaachenbach.com) via Supabase Auth; everything else is
-- either public-read (published posts, post images) or service-role only.

create table posts (
  id uuid primary key default gen_random_uuid(),
  paragraph_id text unique,
  slug text unique not null,
  title text not null,
  subtitle text,
  categories text[] default '{}',
  hero_image_url text,
  body_json jsonb not null, -- TipTap document
  body_html text not null, -- rendered, used for site + email
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'published')),
  published_at timestamptz,
  updated_at timestamptz default now(),
  arweave_tx_id text,
  arweave_version int default 0,
  content_hash text
);

create table subscribers (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  status text not null default 'pending' check (status in ('pending', 'active', 'unsubscribed', 'bounced', 'complained')),
  source text,
  consent_at timestamptz,
  confirmed_at timestamptz,
  confirm_token text unique,
  unsubscribe_token text unique default encode(gen_random_bytes(16), 'hex'),
  created_at timestamptz default now()
);

create table newsletter_sends (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references posts(id),
  subject text,
  started_at timestamptz default now(),
  recipient_count int,
  status text
);

create table send_log (
  send_id uuid references newsletter_sends(id),
  subscriber_id uuid references subscribers(id),
  resend_id text,
  status text,
  primary key (send_id, subscriber_id)
);

alter table posts enable row level security;
alter table subscribers enable row level security;
alter table newsletter_sends enable row level security;
alter table send_log enable row level security;

-- Public can read only published posts. Everything else is admin or service role.
create policy "public reads published" on posts for select
  using (status = 'published' and published_at <= now());

create policy "admin all posts" on posts for all
  using (auth.jwt()->>'email' = 'contact@stellaachenbach.com')
  with check (auth.jwt()->>'email' = 'contact@stellaachenbach.com');

create policy "admin all subscribers" on subscribers for all
  using (auth.jwt()->>'email' = 'contact@stellaachenbach.com')
  with check (auth.jwt()->>'email' = 'contact@stellaachenbach.com');

create policy "admin all newsletter_sends" on newsletter_sends for all
  using (auth.jwt()->>'email' = 'contact@stellaachenbach.com')
  with check (auth.jwt()->>'email' = 'contact@stellaachenbach.com');

create policy "admin all send_log" on send_log for all
  using (auth.jwt()->>'email' = 'contact@stellaachenbach.com')
  with check (auth.jwt()->>'email' = 'contact@stellaachenbach.com');

-- Storage: bucket "post-images" (public read, admin write).
insert into storage.buckets (id, name, public)
values ('post-images', 'post-images', true)
on conflict (id) do nothing;

create policy "public read post-images" on storage.objects for select
  using (bucket_id = 'post-images');

create policy "admin write post-images" on storage.objects for insert
  with check (bucket_id = 'post-images' and auth.jwt()->>'email' = 'contact@stellaachenbach.com');

create policy "admin update post-images" on storage.objects for update
  using (bucket_id = 'post-images' and auth.jwt()->>'email' = 'contact@stellaachenbach.com');

create policy "admin delete post-images" on storage.objects for delete
  using (bucket_id = 'post-images' and auth.jwt()->>'email' = 'contact@stellaachenbach.com');
