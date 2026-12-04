// Clicked directly from the confirmation email — a plain top-level
// navigation, so there's no Authorization/apikey header at all for the
// gateway to check (verify_jwt is off, see ../../config.toml). Updates the
// subscriber row with the service_role key — there's no public update RLS
// policy on `subscribers` (the public can only ever insert a pending row,
// per migration 0007, never update one) — then redirects to a plain
// branded page on the actual site rather than returning bare JSON/HTML from
// the function itself.
import { createClient } from 'npm:@supabase/supabase-js@2'

const SITE_URL = 'https://stellaachenbach.com'

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get('token')
  if (!token) return Response.redirect(`${SITE_URL}/subscribe/confirmed?ok=0`, 302)

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  const { data: subscriber } = await supabase.from('subscribers').select('id, status').eq('confirm_token', token).maybeSingle()

  if (!subscriber || subscriber.status !== 'pending') {
    return Response.redirect(`${SITE_URL}/subscribe/confirmed?ok=0`, 302)
  }

  // confirm_token cleared on use — a confirm link only works once.
  await supabase
    .from('subscribers')
    .update({ status: 'active', confirmed_at: new Date().toISOString(), confirm_token: null })
    .eq('id', subscriber.id)

  return Response.redirect(`${SITE_URL}/subscribe/confirmed?ok=1`, 302)
})
