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

// Matches the reference layout Stella supplied (Confirmation email.svg):
// left-aligned throughout (not centered), bold reserved for the heading and
// button only — body copy is regular weight, which is the actual brand
// convention (PageHeader etc. on the site itself never center a text block
// either).
//
// Three things the first version got wrong, confirmed against a real
// screenshot of this landing in Gmail:
// - The wordmark was plain bold text. The real logo (a flat solid-neutron
//   wordmark Stella supplied directly, rasterized from her SVG — the
//   animated arc/outline effect on the homepage itself is a live React/SVG
//   component, not a static asset, so it can't be reused here) is checked
//   into public/brand/wordmark-email.png and served from the live site —
//   email clients have very patchy inline-SVG support, but <img> is
//   universal.
// - font-family was only set on the outer table, relying on inheritance.
//   Gmail strips inherited styling more aggressively than direct styling on
//   the leaf element, which is why body text rendered in a different
//   fallback font than the heading — every span/a below repeats
//   font-family directly instead of relying on the table's cascade.
// - The button had no border-radius, unlike every button on the actual
//   site (rounded-[4px]).
//
// Geist is genuinely on Google Fonts (confirmed by fetching its css2 URL
// directly) — a <link> in <head> gives clients that honor it (Apple Mail,
// some webmail) a shot at loading the real font; Gmail and others that
// strip custom fonts/links entirely fall through to Helvetica/Arial, close
// enough in character not to look like a mismatched typeface. Brand colors
// (--color-supernova/neutron/pink-dwarf in index.css) are literal hex since
// CSS custom properties aren't supported in most email clients either.
function confirmationEmailHtml(confirmUrl) {
  const bodyFont = `'Geist', Helvetica, Arial, sans-serif`
  const fontStyle = `font-family:${bodyFont};`
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap" />
  </head>
  <body style="margin:0;padding:0;background-color:#FEE6EA;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FEE6EA;">
      <tr>
        <td align="center" style="padding:56px 24px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
            <tr>
              <td style="padding-bottom:40px;">
                <img src="https://stellaachenbach.com/brand/wordmark-email.png" width="600" height="42" alt="Stella Achenbach" style="display:block;border:0;" />
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:10px;">
                <span style="${fontStyle}font-size:12px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:#FF99D8;">// Subscription</span>
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:20px;">
                <span style="${fontStyle}font-size:26px;font-weight:700;letter-spacing:0.3px;text-transform:uppercase;color:#131718;">Confirm your subscription</span>
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:16px;">
                <span style="${fontStyle}font-size:15px;font-weight:400;line-height:1.7;color:#131718;">You're almost in, and I'm genuinely happy you stopped by.<br />
This blog is where I think out loud about design, creation, game culture,<br />
the future of creative ownership and technology.<br />
I'd love for you to join my journey and watch it unfold over time.</span>
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:32px;">
                <span style="${fontStyle}font-size:15px;font-weight:400;line-height:1.7;color:#131718;">Confirm your email below, and you'll be part of everything that follows.</span>
              </td>
            </tr>
            <tr>
              <td align="left" style="padding-bottom:40px;">
                <a href="${confirmUrl}" style="${fontStyle}display:inline-block;background-color:#131718;color:#FEE6EA;text-decoration:none;font-weight:700;font-size:13px;letter-spacing:1.5px;text-transform:uppercase;padding:16px 28px;border-radius:4px;">Confirm your subscription</a>
              </td>
            </tr>
            <tr>
              <td align="right">
                <a href="https://stellaachenbach.com/blog" style="${fontStyle}font-size:12px;font-weight:500;letter-spacing:0.5px;text-transform:uppercase;color:#131718;text-decoration:none;">stellaachenbach.com/blog</a>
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
  return `You're almost in, and I'm genuinely happy you stopped by.
This blog is where I think out loud about design, creation, game culture,
the future of creative ownership and technology.
I'd love for you to join my journey and watch it unfold over time.

Confirm your email below, and you'll be part of everything that follows.

${confirmUrl}`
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
