// Called from the admin panel after a publish/unpublish action, and from the
// publish-scheduled function's internal cron run, since the public blog's
// SEO-facing pages (crawler snapshots, sitemap, RSS, blog index) are
// generated at Netlify build time by scripts/prerender-blog.mjs, not on
// every write to Supabase. The build hook URL is a secret (set via
// `supabase secrets set NETLIFY_BUILD_HOOK_URL=...`) rather than something
// the client calls directly, so a leaked anon key can't be used to spam
// rebuilds — this function only lets through a browser call whose JWT
// resolves to the admin email (same trust the table's RLS policies use), or
// a server-to-server call presenting the service_role key directly (the
// scheduled-publish cron job has no user session to carry a JWT from).
//
// Deployed with gateway-level JWT verification OFF (see ../../config.toml):
// a browser's CORS preflight (OPTIONS) never carries an Authorization header
// by spec, so the gateway's own verify_jwt check 401s it before this code
// ever runs, and that 401 has no CORS headers — the browser can't read it
// and supabase-js surfaces a generic "Failed to send a request to the Edge
// Function". Auth is fully handled below instead.
import { createClient } from 'npm:@supabase/supabase-js@2'

const ADMIN_EMAIL = 'contact@stellaachenbach.com'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS_HEADERS })

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return new Response('Unauthorized', { status: 401, headers: CORS_HEADERS })

  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const isServiceRole = authHeader === `Bearer ${serviceRoleKey}`

  if (!isServiceRole) {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    })

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()
    if (authError || user?.email !== ADMIN_EMAIL) {
      return new Response('Forbidden', { status: 403, headers: CORS_HEADERS })
    }
  }

  const hookUrl = Deno.env.get('NETLIFY_BUILD_HOOK_URL')
  if (!hookUrl) {
    return new Response(JSON.stringify({ error: 'NETLIFY_BUILD_HOOK_URL secret not set' }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    })
  }

  const res = await fetch(hookUrl, { method: 'POST' })
  if (!res.ok) {
    return new Response(JSON.stringify({ error: `Netlify build hook responded ${res.status}` }), {
      status: 502,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    })
  }

  return new Response(JSON.stringify({ ok: true }), { headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } })
})
