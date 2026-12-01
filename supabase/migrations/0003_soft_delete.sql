-- Soft-delete for posts: "Delete" sets deleted_at instead of removing the
-- row, so it can be restored from the admin's Trash view. Permanent removal
-- only happens via an explicit "Delete forever" action, or lazily once a
-- trashed post is older than 30 days (purged client-side whenever the admin
-- opens Post Overview — see PostList.jsx).
alter table posts add column if not exists deleted_at timestamptz;

drop policy if exists "public reads published" on posts;
create policy "public reads published" on posts for select
  using (status = 'published' and published_at <= now() and deleted_at is null);
