# Migrations

Applied in order, `0001` first. Each file is self-contained and safe to re-run (`if not exists` / `if exists` guards throughout), so re-applying one that already ran is a no-op rather than an error.

**How these actually get applied to the live project:** not via `supabase db push`. The CLI token linked to this project doesn't have `database_write` permission (`supabase db push` fails with a `DbConfigLoginRoleStatusError`), so every migration here has been run by hand — paste the file's contents into the Supabase Dashboard → SQL Editor → Run, in order. If you're setting up your own Supabase project from scratch instead of reusing this one, the same manual process applies: run `0001` through the latest file, in order, in the SQL Editor.

| File | What it does |
|---|---|
| `0001_init.sql` | Core schema: `posts`, `subscribers`, `newsletter_sends`, `send_log`, the `post-images` storage bucket, and the RLS policies that lock all admin access to one hardcoded email. **If you're forking this for yourself, change the email here** — see the README's "Making this your own" section. |
| `0002_seo_fields.sql` | Optional per-post SEO overrides (`seo_title`, `seo_description`, `seo_image_url`) — all nullable, falling back to the post's own title/subtitle/hero image when unset. |
| `0003_soft_delete.sql` | Soft-delete for posts (`deleted_at`) — "Delete" in the admin sets this instead of removing the row, so it can be restored from Trash; permanent removal is a separate explicit action. |
| `0004_scheduled_publish.sql` | A `pg_cron` job (every 5 minutes) that flips any post whose scheduled publish time has arrived to `published` and triggers a site rebuild. **Requires a one-time manual step before running this file** — see the comment at the top of it: create a `service_role_key` secret in Supabase Vault first, since that's a real secret value that doesn't belong in a tracked migration. |
| `0005_subscriber_fields.sql` | Adds `name`/`source` to `subscribers`, carried over from a one-time CSV import of an old Paragraph export. Not relevant if you're starting a subscriber list from zero. |
| `0006_subscriber_unsubscribed_at.sql` | Bugfix — adds a column (`unsubscribed_at`) that admin/importer code already assumed existed but was never actually in the original schema. |
| `0007_public_subscribe.sql` | RLS policy letting the public subscribe form insert its own row — but only ever as `pending`, never able to mark itself `active` directly. |
| `0008_subscriber_email_optional.sql` | Makes `email` nullable on `subscribers` (wallet-only subscribers are real, carried over from the same old Paragraph export), with a check constraint requiring at least one of email/wallet address. |
| `0009_post_excerpt.sql` | Adds a stored `excerpt` column to `posts`, computed once at save time — fixes an N+1 query where the blog index fetched every post's full body just to derive a short excerpt. |
| `0010_newsletter_drafts.sql` | Repurposes `newsletter_sends` from a pure send-event log into also holding the draft itself before it's ever sent (`body_json`, `body_html`, proper timestamps, a `status` check constraint covering `draft`/`sending`/`sent`/`failed`). |
| `0011_newsletter_hero_image.sql` | Adds `hero_image_url` to `newsletter_sends` — a dedicated hero image slot, separate from one inserted into the body content. |
| `0012_send_log_cascade.sql` | Bugfix — `send_log`'s foreign key to `newsletter_sends` had no `ON DELETE` behavior, so deleting a sent newsletter was blocked by its own per-recipient tracking rows. Now cascades. |
| `0013_analytics.sql` | `post_views` (public insert, admin select) and `newsletter_clicks` (admin select only — written by the `track-click` Edge Function via the service_role key) for the admin `/admin/analytics` page. No cookies/visitor ID/PII, separate from the existing consent-gated GA tag. |

## Adding a new migration

Name it `NNNN_short_description.sql`, one more than the highest existing number, zero-padded to 4 digits. Write it to be safely re-runnable (`if not exists` / `if exists`, `on conflict do nothing`, etc.) — there's no migration-tracking table enforcing each one only runs once, since they're applied by hand.
