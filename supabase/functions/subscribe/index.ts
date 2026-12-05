// Public subscribe endpoint — fronts the `subscribers` table instead of the
// client inserting directly, specifically to close a dead end: resubmitting
// an email that's already sitting in the table as `pending` (e.g. the first
// confirmation email never arrived) used to just fail with a unique-
// constraint error ("you're already on the list"), with no way to get a
// fresh confirm link short of asking an admin to do it manually. The public
// anon key can't SELECT from `subscribers` at all (no read policy exists —
// see migration 0007's comment), so this lookup-then-decide logic has to
// happen here, with the service_role key, rather than client-side.
//
// Behavior per email already on file:
// - active: no-op, just tells the caller they're already confirmed.
// - pending or unsubscribed: treated as a fresh signup — contact info is
//   refreshed, status resets to pending, and a new confirmation email goes
//   out. Unsubscribed people still have to click a real confirm link again
//   before they're active, same as anyone else — resubmitting the form
//   isn't itself enough to reactivate them.
// - not found: a normal new pending row, same as before.
//
// Wallet-only signups (no email) have no confirmation loop to resend, so
// they always just insert/update straight to pending, same as the direct
// RLS-gated insert path this replaces for the public form.
//
// Deployed with gateway-level JWT verification OFF (see ../../config.toml)
// — same CORS-preflight reasoning as send-confirmation.
import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/
const WALLET_RE = /^0x[a-fA-F0-9]{40}$/

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS_HEADERS })

  const { email: rawEmail, name: rawName, walletAddress: rawWallet } = await req.json().catch(() => ({}))
  const email = rawEmail?.trim().toLowerCase() || null
  const name = rawName?.trim() || null
  const walletAddress = rawWallet?.trim() || null

  if (!email && !walletAddress) return jsonResponse({ error: 'Enter an email or a wallet address.' }, 400)
  if (email && !EMAIL_RE.test(email)) return jsonResponse({ error: 'That doesn’t look like a real email address.' }, 400)
  if (walletAddress && !WALLET_RE.test(walletAddress)) return jsonResponse({ error: 'That wallet address doesn’t look right.' }, 400)

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const nowIso = new Date().toISOString()

  const existing = email
    ? (await supabase.from('subscribers').select('id, status').eq('email', email).maybeSingle()).data
    : null

  let subscriberId

  if (existing) {
    if (existing.status === 'active') return jsonResponse({ ok: true, alreadyActive: true })

    const { error: updateError } = await supabase
      .from('subscribers')
      .update({ name, wallet_address: walletAddress, status: 'pending', unsubscribed_at: null, consent_at: nowIso })
      .eq('id', existing.id)
    if (updateError) return jsonResponse({ error: updateError.message }, 500)
    subscriberId = existing.id
  } else {
    const { data, error: insertError } = await supabase
      .from('subscribers')
      .insert({ email, name, wallet_address: walletAddress, status: 'pending', source: 'site-form', consent_at: nowIso })
      .select('id')
      .single()
    if (insertError) return jsonResponse({ error: insertError.message }, 500)
    subscriberId = data.id
  }

  if (email) {
    try {
      await fetch(`${Deno.env.get('SUPABASE_URL')!}/functions/v1/send-confirmation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscriberId }),
      })
    } catch {
      // Best-effort — they're already correctly in the table either way;
      // see the comment on SubscribeModal for the same reasoning.
    }
  }

  return jsonResponse({ ok: true, confirmedByEmail: Boolean(email) })
})
