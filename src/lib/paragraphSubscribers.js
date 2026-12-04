const WALLET_RE = /^0x[a-fA-F0-9]{40}$/
const KNOWN_STATUSES = new Set(['pending', 'active', 'unsubscribed', 'bounced', 'complained'])

function toIso(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

// Maps one row of Paragraph's own CSV export (email, name, walletAddress,
// source, status, receivesNewsletter, paid, subscribedAt, unsubscribedAt,
// utm) onto our `subscribers` table shape. `paid`/`utm`/`receivesNewsletter`
// are dropped — empty or always-false across every row in the real export,
// and `receivesNewsletter` duplicates the `status` column we already have.
// Returns null for a row with no usable email, so the caller can filter it out.
export function mapParagraphSubscriberRow(row) {
  const email = row.email?.trim().toLowerCase()
  if (!email) return null

  const status = KNOWN_STATUSES.has(row.status?.toLowerCase()) ? row.status.toLowerCase() : 'active'
  const subscribedAt = toIso(row.subscribedAt) ?? new Date().toISOString()
  const wallet = row.walletAddress?.trim()

  return {
    email,
    name: row.name?.trim() || null,
    wallet_address: wallet && WALLET_RE.test(wallet) ? wallet : null,
    status,
    source: `paragraph-${(row.source || 'import').trim().toLowerCase()}`,
    consent_at: subscribedAt,
    confirmed_at: subscribedAt,
    unsubscribed_at: status === 'unsubscribed' ? (toIso(row.unsubscribedAt) ?? subscribedAt) : null,
  }
}
