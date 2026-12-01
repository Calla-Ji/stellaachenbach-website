-- Optional per-post SEO overrides. All nullable — when unset, the prerender
-- script and client-side document meta both fall back to the post's own
-- title/subtitle/hero image, same as before this migration.
alter table posts
  add column if not exists seo_title text,
  add column if not exists seo_description text,
  add column if not exists seo_image_url text;
