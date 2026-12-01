// Invoked every 5 minutes by a pg_cron job (see migration 0004) via pg_net,
// authenticated with the service_role key stored in Supabase Vault — never
// reachable by the browser's anon key, since it bypasses RLS entirely to
// flip any post due for publishing, not just whatever the admin session
// happens to be looking at.
import { createClient } from 'npm:@supabase/supabase-js@2'

Deno.serve(async (req) => {
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const authHeader = req.headers.get('Authorization')
  if (authHeader !== `Bearer ${serviceRoleKey}`) {
    return new Response('Forbidden', { status: 403 })
  }

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, serviceRoleKey)
  const nowIso = new Date().toISOString()

  const { data: due, error: selectError } = await supabase
    .from('posts')
    .select('id')
    .eq('status', 'scheduled')
    .lte('published_at', nowIso)
    .is('deleted_at', null)

  if (selectError) {
    return new Response(JSON.stringify({ error: selectError.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  if (!due.length) {
    return new Response(JSON.stringify({ published: 0 }), { headers: { 'Content-Type': 'application/json' } })
  }

  const { error: updateError } = await supabase
    .from('posts')
    .update({ status: 'published' })
    .in(
      'id',
      due.map((p) => p.id),
    )

  if (updateError) {
    return new Response(JSON.stringify({ error: updateError.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  // Best-effort — the posts are live in the DB (and to real visitors with
  // JS) either way; a failed rebuild just leaves crawlers seeing a stale
  // snapshot until the next trigger (a manual "Rebuild site" click, or the
  // next scheduled-publish run that actually has something due).
  try {
    await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/trigger-build`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${serviceRoleKey}` },
    })
  } catch {
    // swallow — see comment above
  }

  return new Response(JSON.stringify({ published: due.length }), { headers: { 'Content-Type': 'application/json' } })
})
