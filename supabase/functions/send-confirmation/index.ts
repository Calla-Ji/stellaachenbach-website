// Sends a confirmation email via Resend right after a public subscribe-form
// insert, so a `pending` row only ever becomes `active` once the person
// actually clicks a link in their own inbox — the public insert itself
// can't set itself active (see migration 0007's RLS check); this function
// is the other half of that loop.
//
// The recipient email is looked up from the subscriber's own row by id,
// never taken directly from the request body — a caller can only trigger a
// resend to an email address that's already sitting in the table, not an
// arbitrary address of their choosing.
//
// Deployed with gateway-level JWT verification OFF (see ../../config.toml):
// a browser's CORS preflight (OPTIONS) never carries an Authorization
// header by spec, so the gateway's own verify_jwt check would 401 it before
// this code ever runs.
import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const FROM_ADDRESS = 'Stella Achenbach <hello@mail.stellaachenbach.com>'

// Email clients strip @font-face/web fonts entirely, so this approximates
// the site's font-display stack (index.css: "AG Stella", "Arial Black",
// "Helvetica Neue", ...) with its own first real fallback rather than an
// unrelated font — same bold/blocky/uppercase feel, not the site's exact
// custom cut. Brand colors (--color-supernova/neutron/pink-dwarf/wormhole in
// index.css) are used as literal hex since CSS custom properties aren't
// supported in most email clients either. Table-based layout + inline
// styles throughout, since email HTML can't rely on a real stylesheet.
function confirmationEmailHtml(confirmUrl) {
  const displayFont = `'Arial Black', 'Helvetica Neue', Arial, sans-serif`
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background-color:#FEE6EA;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FEE6EA;">
      <tr>
        <td align="center" style="padding:48px 24px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;font-family:Helvetica,Arial,sans-serif;">
            <tr>
              <td style="padding-bottom:28px;text-align:center;">
                <span style="font-family:${displayFont};font-size:15px;font-weight:900;letter-spacing:3px;text-transform:uppercase;color:#131718;">Stella Achenbach</span>
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:8px;text-align:center;">
                <span style="font-family:${displayFont};font-size:12px;font-weight:900;letter-spacing:2px;text-transform:uppercase;color:#FF99D8;">// Subscribe</span>
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:20px;text-align:center;">
                <span style="font-family:${displayFont};font-size:24px;font-weight:900;letter-spacing:0.5px;text-transform:uppercase;color:#131718;">Confirm your subscription</span>
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:28px;text-align:center;">
                <span style="font-size:14px;line-height:1.6;color:#4E5455;">One click and you're set — new posts from the blog land straight in your inbox.</span>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding-bottom:32px;">
                <a href="${confirmUrl}" style="display:inline-block;background-color:#131718;color:#FEE6EA;text-decoration:none;font-family:${displayFont};font-weight:900;font-size:12px;letter-spacing:2px;text-transform:uppercase;padding:14px 32px;border-radius:4px;">Confirm subscription</a>
              </td>
            </tr>
            <tr>
              <td style="text-align:center;">
                <span style="font-size:12px;line-height:1.5;color:#4E5455;">If you didn't request this, you can ignore this email — nothing happens unless you click above.</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`
}

function confirmationEmailText(confirmUrl) {
  return `Confirm your subscription to Stella Achenbach's blog:\n\n${confirmUrl}\n\nIf you didn't request this, you can ignore this email.`
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS_HEADERS })

  const { subscriberId } = await req.json().catch(() => ({}))
  if (!subscriberId) return jsonResponse({ error: 'subscriberId required' }, 400)

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  const { data: subscriber, error: fetchError } = await supabase
    .from('subscribers')
    .select('id, email, status, confirmed_at')
    .eq('id', subscriberId)
    .single()

  if (fetchError || !subscriber) return jsonResponse({ error: 'Subscriber not found' }, 404)

  // No email to confirm (wallet-only signup), already confirmed, or not
  // pending — nothing to send. Not an error: SubscribeModal treats this the
  // same as a successful send either way.
  if (!subscriber.email || subscriber.status !== 'pending' || subscriber.confirmed_at) {
    return jsonResponse({ sent: false })
  }

  const token = crypto.randomUUID()
  const { error: updateError } = await supabase.from('subscribers').update({ confirm_token: token }).eq('id', subscriber.id)
  if (updateError) return jsonResponse({ error: updateError.message }, 500)

  const confirmUrl = `${Deno.env.get('SUPABASE_URL')!}/functions/v1/confirm-subscriber?token=${token}`
  const resendRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${Deno.env.get('RESEND_stellaachenbach_subscribers')!}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: FROM_ADDRESS,
      to: [subscriber.email],
      subject: "Confirm your subscription to Stella Achenbach's blog",
      html: confirmationEmailHtml(confirmUrl),
      text: confirmationEmailText(confirmUrl),
    }),
  })

  if (!resendRes.ok) {
    const body = await resendRes.text()
    return jsonResponse({ error: `Resend responded ${resendRes.status}: ${body}` }, 502)
  }

  return jsonResponse({ sent: true })
})
