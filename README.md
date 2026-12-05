# stellaachenbach.com

Stella Achenbach's personal site: a 3D/animated homepage, a blog, and a subscriber newsletter, all backed by a single-admin content panel. React + Vite on the frontend, Supabase for auth/database/storage/edge functions, Resend for email, Netlify for hosting.

This README covers how the whole thing fits together and how to stand up your own copy of it — the admin panel and newsletter composer in particular, since those are the parts most worth understanding if you're extending this project.

## Tech stack

- **Frontend:** React 19 + Vite (rolldown), Tailwind CSS v4, React Router
- **3D/animation:** react-three-fiber / three.js (the homepage HUD, NOVA avatar, and the `/worlds/*` pages)
- **Rich text editing:** TipTap v3 — two separate configurations, one for blog posts (full-featured) and one for newsletters (deliberately restricted to what's safe in email, see below)
- **Backend:** Supabase — Postgres + Row Level Security, Auth (magic-link only), Storage (post images), Edge Functions (Deno)
- **Email:** Resend, for subscriber confirmation and newsletter sends
- **Hosting:** Netlify, auto-deploying from `main`; a small Node script (`scripts/prerender-blog.mjs`) runs after every build to write real static HTML for the blog index and every post, so crawlers and social-preview bots that don't execute JS still see real content
- **Decentralized archive (optional, per-post):** Arweave via `@ardrive/turbo-sdk` — an admin can permanently archive a published post's content from the post editor, signed client-side via a browser wallet extension (Wander/ArConnect)

## Project structure

```
src/
  components/           Public site pages and components
  components/Admin/     The entire admin panel (see below)
  components/worlds/    One-off 3D/interactive pages under /worlds/*
  lib/                  Shared helpers — Supabase client, Tailwind button styles,
                         image upload/flattening, the two TipTap extension sets
scripts/
  prerender-blog.mjs    Post-build step: writes static dist/blog/**/index.html
  lib/                  Node-side (non-Vite) mirrors of browser-only lib code,
                         for scripts that run outside the Vite dev/build process
supabase/
  migrations/           Hand-applied SQL migrations (see migrations/README.md)
  functions/            Deno edge functions (see "Edge functions" below)
  config.toml           Local Supabase CLI config — which functions skip
                         gateway-level JWT verification, and why
.github/workflows/      Scheduled Netlify rebuild (see "Known rough edge" below)
```

## Local setup

```bash
npm install
cp .env.local.example .env.local   # see below — no example file exists yet, create your own
npm run dev
```

`.env.local` needs:

```
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your project's anon/public key>
SUPABASE_SERVICE_ROLE_KEY=<your project's service_role key — used only by scripts/, never shipped to the browser>
```

These three also need to be set as real environment variables in Netlify's site settings (Site configuration → Environment variables) for production builds — `.env.local` only covers local dev and locally-run scripts.

`npm run build` runs `vite build` and then `scripts/prerender-blog.mjs`, which needs `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` to fetch published posts (via `scripts/lib/env.mjs`, which reads `.env.local` locally or real platform env vars on Netlify). A Supabase outage during a build doesn't fail the whole deploy — the prerender step logs and exits cleanly, so the rest of the site still ships. That specific deploy just won't have the blog's static SEO snapshot (real visitors are unaffected either way, since the client-side app renders posts normally; it only matters to crawlers that don't execute JS) until the next build succeeds.

## Setting up your own Supabase project

1. Create a project at supabase.com, grab its URL, anon key, and service_role key for `.env.local`.
2. Run every file in `supabase/migrations/` in order, by hand, via the Supabase Dashboard's SQL Editor. See `supabase/migrations/README.md` for what each one does and why — notably, `0004_scheduled_publish.sql` requires creating a Vault secret first (instructions in that file's own comment), and `0001_init.sql` hardcodes an admin email you need to change (see "Making this your own" below).
3. Deploy the edge functions: `supabase functions deploy` (requires `supabase link`-ing the CLI to your project first). Each function's gateway JWT-verification setting lives in `supabase/config.toml` — several are deliberately `verify_jwt = false` with the real auth check done inside the function itself, because a browser's CORS preflight request never carries an Authorization header and would otherwise get rejected by the gateway before the function's own, more specific check ever runs. Each function's top-of-file comment explains its own reasoning.
4. Set the edge function secrets Supabase needs at runtime:
   ```bash
   supabase secrets set RESEND_stellaachenbach_subscribers=<your Resend API key>
   supabase secrets set NETLIFY_BUILD_HOOK_URL=<your Netlify build hook URL>
   ```
   (`RESEND_stellaachenbach_subscribers` is this project's actual secret name — a holdover from how it was originally set up. If you're forking this, you can rename it to whatever you like, just update the two `Deno.env.get(...)` call sites in `supabase/functions/send-confirmation` and `supabase/functions/send-newsletter` to match.)
5. In Resend, verify the sending domain you intend to use as `FROM_ADDRESS` in `send-confirmation` and `send-newsletter` (both currently hardcoded to `hello@mail.stellaachenbach.com`).

## Edge functions

| Function | Purpose |
|---|---|
| `trigger-build` | Pings the Netlify build hook after a publish/unpublish action, or from `publish-scheduled`'s cron run — the blog's SEO-facing pages are static, generated at build time, not on every database write. |
| `publish-scheduled` | Invoked every 5 minutes by a `pg_cron` job (`0004_scheduled_publish.sql`) — flips any post whose scheduled time has arrived to `published` and calls `trigger-build`. |
| `subscribe` | Public subscribe-form endpoint. Fronts the `subscribers` table instead of a direct client insert, so resubmitting an already-pending or previously-unsubscribed email resets it to a fresh pending state with a new confirmation email, instead of just failing on a unique-constraint error. |
| `send-confirmation` | Sends the double-opt-in confirmation email via Resend right after a subscribe. |
| `confirm-subscriber` | The link clicked from that confirmation email — flips a subscriber to `active`. |
| `unsubscribe` | The link in every newsletter's footer — flips a subscriber to `unsubscribed`. Works even for someone never actually emailed yet, since every subscriber gets an unsubscribe token at insert time. |
| `send-newsletter` | Admin-only. Sends one newsletter draft to every active subscriber with an email, via Resend, one at a time (fine at this list's size — worth batching if it ever grows into the thousands). Builds the actual email HTML around the draft's `body_html` — see "The newsletter composer" below. |

## Admin panel

Visiting `/admin` prompts a magic-link sign-in (Supabase Auth, passwordless — no password to manage at all). There is exactly one admin, gated two ways:
- **UI gate:** `src/lib/adminConfig.js` exports `ADMIN_EMAIL`; `AdminApp.jsx` only renders the panel if the signed-in session's email matches.
- **Real enforcement:** every table's Row Level Security policy (`0001_init.sql`) independently checks `auth.jwt()->>'email'` against the same hardcoded email — so even a tampered client can't read or write anything beyond what that one email's session is allowed to, regardless of what the UI shows.

Three sections, under `/admin/*`:

### Posts (`/admin`, `/admin/posts/:id`)

A full TipTap-based blog editor (`PostEditor.jsx`) — headings, lists, tables, images, a collapsible "Details" block (a real, genuinely-collapsing one — this is a normal browser page, not email), SEO field overrides, scheduled publishing, soft-delete/restore, and an optional one-click permanent Arweave archive of a published post. Saving writes both the TipTap JSON (`body_json`, for re-editing) and rendered HTML (`body_html`, for the public site) to the `posts` table, and calls `trigger-build` on publish/unpublish so the static prerendered pages stay current.

A published post has a **"Draft as newsletter"** button that hands off to a pre-filled newsletter draft (see below).

### Subscribers (`/admin/subscribers`)

A plain list/search/status view over the `subscribers` table — manual status changes (e.g. force-unsubscribe), nothing fancier.

### Newsletter (`/admin/newsletter`, `/admin/newsletter/new`, `/admin/newsletter/:id`)

**The newsletter composer is the part most worth understanding if you're extending this project**, because almost every decision in it is a workaround for how little of real CSS/HTML actually survives in an inbox — Gmail in particular. This isn't a generic rich-text editor; it's deliberately far more restricted than the blog editor.

**How it works:** each "issue" is a row in `newsletter_sends`, created as a `draft` either from scratch (sidebar → New Newsletter) or pre-filled from a published post (the post editor's "Draft as newsletter" button — subject, hero image, subtitle, a short auto-generated excerpt, and a "Read Now" button linking back to the post). You compose freely in a TipTap editor with its own restricted toolbar, then hit Send — which is a deliberate, separate, manual action, not something that happens automatically on publish. Autosave persists `body_json`/`body_html` as you type. Once sent, an issue becomes permanently read-only (shown via a separate static preview component, not the live editor — re-opening the editor on a sent issue was an earlier, since-fixed bug, since loading content into a TipTap editor fires its own change event that autosave would otherwise immediately re-save over the sent record).

**Why the newsletter's TipTap config (`src/lib/tiptap/newsletterExtensions.js`) looks the way it does:** every block type in it renders to plain, old, table-and-inline-style-based HTML, because that's genuinely all that's reliable across email clients. Concretely, confirmed by real test sends, not assumption:
- No CSS `position` (Gmail strips it from inline styles outright)
- No `::marker`, no `accent-color` (unsupported — list bullets/numbers and checkbox fills need plain `color`/`background-color` instead)
- No video/iframe playback anywhere (YouTube links render as a clickable thumbnail with a play-icon overlay, not an embed)
- No JavaScript at all, which also means no real collapsible/toggle UI — the "Callout" block looks like one but is always fully expanded
- Images laid out side-by-side (the "Gallery" block) use a real `<table>` with one `<td>` per image, since CSS grid/flex isn't reliable
- Custom fonts don't reliably load in email — the newsletter uses Geist (loaded via a Google Fonts `<link>` the email itself declares) instead of the site's actual display typeface

If you add a new block type, assume none of the above works until you've confirmed otherwise with a real test send — a headless check is still worth doing first (construct a real TipTap `Editor` instance under `jsdom` and inspect `.getHTML()` for ProseMirror schema errors), but it only catches structural bugs, not whether a given CSS property actually survives Gmail's sanitizer.

## Making this your own

If you're forking this rather than just reading it, these are hardcoded to Stella's own setup and need changing:

- **Admin email** — `src/lib/adminConfig.js`, the RLS policies in `supabase/migrations/0001_init.sql`, and the `ADMIN_EMAIL` constant in `supabase/functions/trigger-build/index.ts` and `supabase/functions/send-newsletter/index.ts`. All five must match the email you'll actually sign in with.
- **Sender/site identity** — `FROM_ADDRESS` and `SITE_URL` constants in `send-confirmation`/`send-newsletter`, `SOCIAL_LINKS` in `send-newsletter/index.ts` (manually kept in sync with `src/components/About.jsx`'s own link list — there's no shared module between the Vite app and the Deno functions).
- **Brand colors/fonts** — CSS custom properties in `src/index.css` (`--color-*`, `--font-display`) drive the live site; the email template in `send-newsletter/index.ts` repeats the same hex values as literals, since an email can't read a CSS variable file.
- **Supabase project ref** — hardcoded in the cron job's URL inside `supabase/migrations/0004_scheduled_publish.sql`; edit it before running that migration against a new project.
- **Resend secret name** — see step 4 of the Supabase setup above.

## Known rough edge

`.github/workflows/scheduled-rebuild.yml` hits a Netlify build hook every Wednesday, originally so a new post published on an external platform ("Paragraph," this blog's previous home before it moved to this project's own Supabase-backed admin) would eventually get picked up even though nothing in this repo changed. The blog has been fully Supabase-backed since late November 2026, and every publish/unpublish already triggers an immediate rebuild via `trigger-build` — so this weekly job's original reason no longer applies. It may still be worth keeping as a periodic safety net in case an on-demand trigger is ever missed, but that's a different justification than the one in its current comment. Worth a deliberate decision (keep as a safety net, or remove) rather than leaving the stale reasoning in place.
