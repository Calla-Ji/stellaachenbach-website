export const WALLET_RE = /^0x[a-fA-F0-9]{40}$/

// Resolves a wallet field's raw input into a validated 0x address — typed
// straight in, or as an ENS name (e.g. "vitalik.eth"), resolved via
// ensideas.com's free public ENS API (no key/RPC provider needed for a
// single read-only lookup like this). Returns null for empty input, the
// resolved/validated 0x address otherwise, or throws with a message meant
// to be shown directly to the person filling in the form.
export async function resolveWalletInput(raw) {
  const trimmed = raw.trim()
  if (!trimmed) return null

  if (trimmed.toLowerCase().endsWith('.eth')) {
    const response = await fetch(`https://api.ensideas.com/ens/resolve/${encodeURIComponent(trimmed)}`)
    if (!response.ok) throw new Error('Could not resolve that ENS name — try again or use the 0x address directly.')
    const data = await response.json()
    if (!data.address) throw new Error('That ENS name doesn’t resolve to a wallet.')
    return data.address
  }

  if (!WALLET_RE.test(trimmed)) {
    throw new Error('That wallet address doesn’t look right — expecting 0x followed by 40 hex characters, or an ENS name like name.eth.')
  }
  return trimmed
}
