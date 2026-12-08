// Admin-only — sends a newsletter draft to every active subscriber with an
// email (wallet-only subscribers have nothing to send to). Called via
// supabase.functions.invoke() from the newsletter editor, carrying the
// admin's own session JWT.
//
// Deployed with gateway-level JWT verification OFF (see ../../config.toml),
// same reasoning as trigger-build: a browser's CORS preflight (OPTIONS)
// never carries an Authorization header, so the gateway would 401 it before
// this code's own (much more specific) admin check ever ran. The real
// check below rejects anything that isn't the one admin's authenticated
// session — the anon key alone is a valid JWT too, just not an admin one.
import { createClient } from 'npm:@supabase/supabase-js@2'

const ADMIN_EMAIL = 'contact@stellaachenbach.com'
const FROM_ADDRESS = 'Stella Achenbach <hello@mail.stellaachenbach.com>'
const SITE_URL = 'https://stellaachenbach.com'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } })
}

// Routes every link inside the TipTap-authored body (CTA buttons, inline
// marks, the YouTube thumbnail) through track-click before it reaches the
// real target, so /admin/analytics can show a click count per send. Safe as
// a plain regex here, unlike arbitrary HTML, because body_html only ever
// contains NewsletterEditor's own rendered output — never third-party input.
// The wrapper's own social/site/unsubscribe links live outside body_html
// (added separately in newsletterEmailHtml) and are intentionally left
// untracked.
// sendId is omitted (not just empty) for test sends, so a preview click logs
// with no send_id rather than inflating the real issue's click count.
// linkParams additionally tags each link's real (post-redirect) target —
// test sends add preview=1, which BlogPost.jsx reads to skip logging a
// post_views row, so clicking "Read Now" while proofreading a test doesn't
// inflate the real view count either.
function trackLinks(bodyHtml, sendId, linkParams = {}) {
  return bodyHtml.replace(/href="([^"]+)"/g, (match, href) => {
    let target = href
    if (Object.keys(linkParams).length) {
      try {
        const targetUrl = new URL(href)
        Object.entries(linkParams).forEach(([key, value]) => targetUrl.searchParams.set(key, value))
        target = targetUrl.toString()
      } catch {
        // Not an absolute URL (e.g. a stray mailto: link) — leave as-is.
      }
    }
    const params = new URLSearchParams({ url: target })
    if (sendId) params.set('send', sendId)
    const trackedUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/track-click?${params.toString()}`
    return `href="${trackedUrl}"`
  })
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// Social links, same set/order/URLs as src/components/About.jsx's
// EXTERNAL_LINKS (plus Bluesky, not yet on that page either) — kept in
// sync by hand since About.jsx is a public React component and this is a
// Deno edge function; there's no shared module between the two runtimes.
const SOCIAL_LINKS = [
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/stella-achenbach/' },
  { label: 'YouTube', href: 'https://www.youtube.com/@stellaachenbach' },
  { label: 'Bluesky', href: 'https://bsky.app/profile/stellaachenbach.bsky.social' },
  { label: 'Instagram', href: 'https://www.instagram.com/stellaachenbach/' },
  { label: 'TikTok', href: 'https://www.tiktok.com/@stellaachenbach' },
]

// Same fixed brand shell as the confirmation email (send-confirmation) —
// forced-light-mode meta/CSS for Gmail ("only light", plus the data-ogsc/
// u+.gmail-fix fallbacks), Geist with a close fallback — with the issue's
// own TipTap-rendered body HTML dropped into the content area. `.nl-content`
// styles exactly the tags newsletterEditorExtensions can produce; nothing
// else is possible to author, so nothing else needs a rule.
//
// The hero image sits in its own full-width <tr>, outside the
// max-width:640px content table, so it spans the whole rendered width
// rather than just the card — and as a plain width:100% height:auto <img>,
// not a cropped box, since hero uploads are authored at a fixed 2160x1080
// (2:1) and the image's own aspect ratio already reproduces that at any
// width. Subject is uppercased in JS as well as via CSS, in case a client
// ignores text-transform.
function newsletterEmailHtml(heroImageUrl, subject, bodyHtml, unsubscribeUrl) {
  const bodyFont = `'Geist', Helvetica, Arial, sans-serif`
  const fontStyle = `font-family:${bodyFont};`
  const socialLinksHtml = SOCIAL_LINKS.map(
    (link) =>
      `<a href="${link.href}" class="force-text" style="${fontStyle}color:#4E5455;text-decoration:none;">${link.label}</a>`,
  ).join('&nbsp;&middot;&nbsp;')

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="color-scheme" content="only light" />
    <meta name="supported-color-schemes" content="only light" />
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap" />
    <style>
      :root { color-scheme: only light; supported-color-schemes: only light; }
      [data-ogsc] .force-bg, [data-ogsb] .force-bg,
      u + .gmail-fix .force-bg { background-color: #FEE6EA !important; }
      [data-ogsc] .force-text, [data-ogsb] .force-text,
      u + .gmail-fix .force-text { color: #131718 !important; }
      [data-ogsc] .force-accent, [data-ogsb] .force-accent,
      u + .gmail-fix .force-accent { color: #FF99D8 !important; }
      @media (prefers-color-scheme: dark) {
        .force-bg { background-color: #FEE6EA !important; }
        .force-text { color: #131718 !important; }
        .force-accent { color: #FF99D8 !important; }
      }
      .nl-content h2 { font-family: 'Geist', Helvetica, Arial, sans-serif; font-size: 20px; font-weight: 700; letter-spacing: 0.3px; text-transform: uppercase; color: #131718; margin: 0 0 12px; }
      .nl-content h3 { font-family: 'Geist', Helvetica, Arial, sans-serif; font-size: 17px; font-weight: 700; letter-spacing: 0.2px; text-transform: uppercase; color: #131718; margin: 0 0 12px; }
      .nl-content h4 { font-family: 'Geist', Helvetica, Arial, sans-serif; font-size: 15px; font-weight: 700; letter-spacing: 0.2px; color: #131718; margin: 0 0 12px; }
      .nl-content p { font-family: 'Geist', Helvetica, Arial, sans-serif; font-size: 15px; line-height: 1.7; color: #131718; margin: 0 0 16px; }
      .nl-content a { color: #131718; text-decoration: underline; }
      .nl-content blockquote { margin: 0 0 16px; padding-left: 16px; border-left: 3px solid #FF99D8; font-style: italic; color: #4E5455; }
      .nl-content ul, .nl-content ol { font-family: 'Geist', Helvetica, Arial, sans-serif; font-size: 15px; line-height: 1.7; margin: 0 0 16px; padding-left: 20px; }
      .nl-content .task-list { list-style: none; padding-left: 0; }
      .nl-content .task-list-item { list-style: none; }
      .nl-content img { max-width: 100%; display: block; border-radius: 4px; margin: 0 0 16px; border: 1px solid rgba(19,23,24,0.1); }
      .nl-content hr { border: none; border-top: 1px solid rgba(19,23,24,0.15); margin: 24px 0; }
      .nl-content .nl-table { width: 100%; margin: 0 0 16px; border-collapse: collapse; font-family: 'Geist', Helvetica, Arial, sans-serif; font-size: 14px; }
      .nl-content .nl-table th, .nl-content .nl-table td { padding: 8px 12px; border: 1px solid rgba(19,23,24,0.15); text-align: left; vertical-align: top; }
      .nl-content .nl-table th { background-color: rgba(19,23,24,0.04); text-transform: uppercase; letter-spacing: 0.04em; font-size: 12px; color: #131718; }
      .nl-content .nl-table p { margin: 0; }
      .nl-content [data-type="detailsContent"] p:last-child { margin-bottom: 0; }
    </style>
  </head>
  <body class="force-bg" style="margin:0;padding:0;background-color:#FEE6EA;" bgcolor="#FEE6EA">
    <u></u>
    <div class="gmail-fix">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#FEE6EA" class="force-bg" style="background-color:#FEE6EA;">
      ${
        heroImageUrl
          ? `<tr>
        <td bgcolor="#FEE6EA" class="force-bg" style="background-color:#FEE6EA;">
          <img src="${heroImageUrl}" alt="" style="display:block;width:100%;height:auto;" />
        </td>
      </tr>`
          : ''
      }
      <tr>
        <td align="center" bgcolor="#FEE6EA" class="force-bg" style="padding:0 0 56px;background-color:#FEE6EA;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#FEE6EA" class="force-bg" style="max-width:640px;background-color:#FEE6EA;">
            <tr>
              <td bgcolor="#FEE6EA" class="force-bg" style="padding:${heroImageUrl ? '32px' : '0'} 24px 10px;background-color:#FEE6EA;">
                <span class="force-accent" style="${fontStyle}font-size:12px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:#FF99D8;">// Newsletter</span>
              </td>
            </tr>
            <tr>
              <td bgcolor="#FEE6EA" class="force-bg" style="padding:0 24px 20px;background-color:#FEE6EA;">
                <span class="force-text" style="${fontStyle}font-size:24px;font-weight:700;letter-spacing:0.3px;text-transform:uppercase;color:#131718;">${escapeHtml(subject).toUpperCase()}</span>
              </td>
            </tr>
            <tr>
              <td bgcolor="#FEE6EA" class="force-bg" style="padding:0 24px 24px;background-color:#FEE6EA;">
                <div style="border-top:1px solid rgba(19,23,24,0.15);font-size:0;line-height:0;">&nbsp;</div>
              </td>
            </tr>
            <tr>
              <td bgcolor="#FEE6EA" class="force-bg nl-content" style="padding:0 24px 24px;background-color:#FEE6EA;">
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td bgcolor="#FEE6EA" class="force-bg" style="padding:0 24px;background-color:#FEE6EA;">
                <div style="border-top:1px solid rgba(19,23,24,0.15);font-size:0;line-height:0;">&nbsp;</div>
              </td>
            </tr>
            <tr>
              <td bgcolor="#FEE6EA" class="force-bg" style="padding:24px 24px 0;background-color:#FEE6EA;">
                <img src="https://stellaachenbach.com/brand/wordmark-email.png" width="200" height="14" alt="Stella Achenbach" style="display:block;border:0;margin-bottom:16px;" />
                <p style="${fontStyle}margin:0 0 12px;font-size:11px;letter-spacing:0.5px;text-transform:uppercase;line-height:1.8;">
                  <a href="${SITE_URL}/" class="force-text" style="${fontStyle}color:#131718;text-decoration:none;">Website</a>&nbsp;&middot;&nbsp;<a href="${SITE_URL}/blog" class="force-text" style="${fontStyle}color:#131718;text-decoration:none;">Blog</a>&nbsp;&middot;&nbsp;${socialLinksHtml}
                </p>
                <p style="${fontStyle}margin:0;font-size:11px;color:#4E5455;">
                  <a href="${unsubscribeUrl}" class="force-text" style="${fontStyle}color:#4E5455;text-decoration:underline;">Unsubscribe</a>
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    </div>
  </body>
</html>`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS_HEADERS })

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return jsonResponse({ error: 'Unauthorized' }, 401)

  const supabaseAuth = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: authHeader } },
  })
  const {
    data: { user },
    error: authError,
  } = await supabaseAuth.auth.getUser()
  if (authError || user?.email !== ADMIN_EMAIL) return jsonResponse({ error: 'Forbidden' }, 403)

  const { issueId, test } = await req.json().catch(() => ({}))
  if (!issueId) return jsonResponse({ error: 'issueId required' }, 400)

  const supabase = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'))

  const { data: issue, error: issueError } = await supabase.from('newsletter_sends').select('*').eq('id', issueId).single()
  if (issueError || !issue) return jsonResponse({ error: 'Newsletter not found' }, 404)
  if (!issue.subject?.trim()) return jsonResponse({ error: 'Give it a subject before sending.' }, 400)

  // A test send always goes to the logged-in admin's own address (the same
  // one just authenticated above) — never touches newsletter_sends' status/
  // recipient_count, send_log, or the real subscriber list, and works even
  // on an already-sent issue, so it doubles as a "see exactly what went out"
  // check after the fact.
  if (test) {
    const trackedBodyHtml = trackLinks(issue.body_html, null, { preview: '1' })
    const html = newsletterEmailHtml(issue.hero_image_url, issue.subject, trackedBodyHtml, `${SITE_URL}/blog`)
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get('RESEND_stellaachenbach_subscribers')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM_ADDRESS, to: [user.email], subject: `[TEST] ${issue.subject}`, html }),
    })
    if (!resendRes.ok) {
      const body = await resendRes.json().catch(() => ({}))
      return jsonResponse({ error: body.message || 'Test send failed.' }, 500)
    }
    return jsonResponse({ ok: true, test: true })
  }

  if (issue.status === 'sent') return jsonResponse({ error: 'This newsletter was already sent.' }, 400)

  const { data: recipients, error: recipientsError } = await supabase
    .from('subscribers')
    .select('id, email, unsubscribe_token')
    .eq('status', 'active')
    .not('email', 'is', null)
  if (recipientsError) return jsonResponse({ error: recipientsError.message }, 500)
  if (!recipients.length) return jsonResponse({ error: 'No active subscribers with an email to send to.' }, 400)

  await supabase.from('newsletter_sends').update({ status: 'sending' }).eq('id', issueId)

  const trackedBodyHtml = trackLinks(issue.body_html, issueId)

  // One-by-one rather than Resend's batch endpoint — simplest option, fine
  // at current list sizes (low hundreds at most); worth revisiting for
  // Resend's /emails/batch endpoint if the active list grows enough that a
  // sequential loop risks the function's execution time limit.
  let sentCount = 0
  let failedCount = 0
  for (const recipient of recipients) {
    const unsubscribeUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/unsubscribe?token=${recipient.unsubscribe_token}`
    const html = newsletterEmailHtml(issue.hero_image_url, issue.subject, trackedBodyHtml, unsubscribeUrl)
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${Deno.env.get('RESEND_stellaachenbach_subscribers')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: FROM_ADDRESS, to: [recipient.email], subject: issue.subject, html }),
    })
    if (resendRes.ok) {
      const body = await resendRes.json().catch(() => ({}))
      sentCount++
      await supabase.from('send_log').insert({ send_id: issueId, subscriber_id: recipient.id, resend_id: body.id ?? null, status: 'sent' })
    } else {
      failedCount++
      await supabase.from('send_log').insert({ send_id: issueId, subscriber_id: recipient.id, status: 'failed' })
    }
  }

  await supabase.from('newsletter_sends').update({ status: 'sent', sent_at: new Date().toISOString(), recipient_count: sentCount }).eq('id', issueId)

  return jsonResponse({ recipientCount: sentCount, failedCount })
})
