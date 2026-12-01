import { useState } from 'react'

// Wander (ArConnect's successor) injects window.arweaveWallet — connecting
// and signing both happen inside the extension, so the wallet's private key
// never reaches this page or any server. Mirrors ar.io's own Vite/browser
// guide (docs.ar.io/build/guides/using-turbo-in-a-browser/vite).
const PERMISSIONS = ['ACCESS_ADDRESS', 'ACCESS_PUBLIC_KEY', 'SIGN_TRANSACTION', 'SIGNATURE']

const ACTION_BUTTON_CLASSES =
  'font-display rounded-[4px] border border-neutron/20 px-3 py-1.5 text-xs uppercase tracking-[0.1em] text-wormhole hover:border-neutron/40 disabled:opacity-50'

function shortAddress(address) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// getContent: async () => string — called at archive time, not before, so
// it can save the post first and return the just-saved HTML (archiving
// stale unsaved edits would be pointless).
// onArchived: async ({ txId, hash }) => void — persists the result; letting
// it throw surfaces the DB error the same way the upload's own errors do.
export function ArweaveArchivePanel({ getContent, existingTxId, existingHash, onArchived }) {
  const [address, setAddress] = useState(null)
  const [connecting, setConnecting] = useState(false)
  const [archiving, setArchiving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function handleConnect() {
    if (typeof window.arweaveWallet === 'undefined') {
      setError('No Arweave wallet extension found — install Wander (wander.app) and reload this page.')
      return
    }
    setConnecting(true)
    setError('')
    try {
      await window.arweaveWallet.connect(PERMISSIONS)
      setAddress(await window.arweaveWallet.getActiveAddress())
    } catch (err) {
      setError(err.message)
    } finally {
      setConnecting(false)
    }
  }

  async function handleArchive() {
    setArchiving(true)
    setError('')
    setMessage('')
    try {
      const html = await getContent()
      const hash = await sha256Hex(html)
      if (existingTxId && hash === existingHash) {
        setMessage(`No changes since the last archive (tx ${existingTxId}).`)
        return
      }

      const { TurboFactory, ArconnectSigner } = await import('@ardrive/turbo-sdk/web')
      const signer = new ArconnectSigner(window.arweaveWallet)
      const turbo = TurboFactory.authenticated({ signer })
      const file = new Blob([html], { type: 'text/html' })

      const result = await turbo.uploadFile({
        fileStreamFactory: () => file.stream(),
        fileSizeFactory: () => file.size,
        dataItemOpts: {
          tags: [
            { name: 'Content-Type', value: 'text/html' },
            { name: 'App-Name', value: 'stellaachenbach-blog-archive' },
          ],
        },
      })

      await onArchived({ txId: result.id, hash })
      setMessage(`Archived — tx ${result.id}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setArchiving(false)
    }
  }

  return (
    <div className="mb-8 grid gap-4 rounded-[8px] border border-neutron/10 p-5">
      <div>
        <p className="font-display text-[11px] uppercase tracking-[0.15em] text-wormhole">Arweave archive (optional)</p>
        <p className="mt-1 text-xs text-wormhole/70">
          Permanently archives this post's current content. Uses your connected Wander wallet to sign and pay — nothing
          happens automatically, and nothing is spent unless the content's actually changed since the last archive.
        </p>
      </div>

      {existingTxId && (
        <p className="text-xs text-wormhole">
          Last archived:{' '}
          <a
            href={`https://arweave.net/${existingTxId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-neutron underline hover:text-pink-dwarf"
          >
            {existingTxId}
          </a>
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {address ? (
          <span className="font-display text-[11px] uppercase tracking-[0.15em] text-neutron">{shortAddress(address)}</span>
        ) : (
          <button type="button" onClick={handleConnect} disabled={connecting} className={ACTION_BUTTON_CLASSES}>
            {connecting ? 'Connecting...' : 'Connect Wander wallet'}
          </button>
        )}
        {address && (
          <button type="button" onClick={handleArchive} disabled={archiving} className={ACTION_BUTTON_CLASSES}>
            {archiving ? 'Archiving...' : 'Archive to Arweave'}
          </button>
        )}
        {message && <span className="text-xs text-wormhole">{message}</span>}
        {error && <span className="text-xs text-pink-dwarf">{error}</span>}
      </div>
    </div>
  )
}
