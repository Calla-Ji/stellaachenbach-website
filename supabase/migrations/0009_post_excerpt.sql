-- The blog index was fetching every single published post's full body_html
-- (up to ~100KB each) just to derive a 2-3 sentence excerpt, then throwing
-- the rest away — an N+1 fetch that got worse with every post published.
-- Storing the excerpt once, computed whenever a post is saved in the admin
-- editor (see PostEditor.jsx's save()), lets the list view pull it from the
-- same lightweight query it already runs, with zero extra requests
-- regardless of how many posts exist.
alter table posts add column if not exists excerpt text;
