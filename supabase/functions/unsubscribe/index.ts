// Clicked from a newsletter email footer (once sending exists), or usable
// right now by visiting the link directly — same verify_jwt=false reasoning
// as confirm-subscriber (a plain top-level navigation carries no auth
// header at all). Every subscriber already has an unsubscribe_token
// (migration 0001's column default), so this works even for someone who's
// never actually been emailed yet.
import { createClient } from 'npm:@supabase/supabase-js@2'

const SITE_URL = 'https://stellaachenbach.com'

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get('token')
  if (!token) return Response.redirect(`${SITE_URL}/subscribe/unsubscribed?ok=0`, 302)

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  const { data: subscriber } = await supabase.from('subscribers').select('id').eq('unsubscribe_token', token).maybeSingle()
  if (!subscriber) return Response.redirect(`${SITE_URL}/subscribe/unsubscribed?ok=0`, 302)

  await supabase.from('subscribers').update({ status: 'unsubscribed', unsubscribed_at: new Date().toISOString() }).eq('id', subscriber.id)

  return Response.redirect(`${SITE_URL}/subscribe/unsubscribed?ok=1`, 302)
})
