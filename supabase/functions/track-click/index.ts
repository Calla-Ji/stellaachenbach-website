// A newsletter link's real href is rewritten (see send-newsletter) to point
// here first — logs one click, then redirects on to the real target. Plain
// top-level navigation from an email client, never a fetch() call, so this
// needs no CORS handling at all, unlike the rest of this project's public
// functions.
//
// Deployed with gateway-level JWT verification OFF (see ../../config.toml)
// for the same reason as unsubscribe/confirm-subscriber: a clicked email
// link carries no Authorization header.
import { createClient } from 'npm:@supabase/supabase-js@2'

Deno.serve(async (req) => {
  const url = new URL(req.url)
  const sendId = url.searchParams.get('send')
  const target = url.searchParams.get('url')

  if (!target) return new Response('Missing url', { status: 400 })

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  await supabase.from('newsletter_clicks').insert({ send_id: sendId, target_url: target })

  return Response.redirect(target, 302)
})
