import { useEffect, useState } from 'react'
import { buttonClasses } from '../lib/buttonStyles'
import { isValidEmail } from '../lib/email'
import { supabase } from '../lib/supabaseClient'
import { resolveWalletInput } from '../lib/wallet'

const INPUT_CLASSES = 'h-10 w-full rounded-[4px] border border-neutron/20 px-3 text-sm text-neutron outline-none focus:border-neutron/40'

// Same full-bleed frosted-glass backdrop as Lightbox, with the form itself
// floating as its own card on top — the glass card look shared with e.g.
// WardrobeScene's inventory panel, rather than a bare form on the blurred
// backdrop with no edge of its own.
//
// Goes through the `subscribe` Edge Function rather than inserting into
// `subscribers` directly — that function can look up an existing row by
// email (the public anon key has no read access to the table at all) and
// decide what to do, which a direct client-side insert can't: resubmitting
// an email already sitting there as `pending` (the first confirmation email
// never arrived, say) used to just fail with "you're already on the list,"
// a dead end with no way to get a fresh link. Now it resets to pending and
// sends a new one instead. An already-`active` email is a true no-op — see
// the function for the full state table.
//
// Email isn't required on its own — only one of email/wallet has to be
// given (enforced at the DB level too, not just here), so an Ethermail-only
// person can subscribe with just a wallet and no classic inbox at all. A
// wallet-only signup has no confirmation loop to go through (nothing to
// click), so it just sits `pending` until manually activated from the
// admin panel.
export function SubscribeModal({ onClose }) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [wallet, setWallet] = useState('')
  const [state, setState] = useState('idle') // idle | working | done | error
  const [message, setMessage] = useState('')
  const [result, setResult] = useState('wallet-only') // wallet-only | confirm-email | already-active

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmedEmail = email.trim().toLowerCase()

    if (!trimmedEmail && !wallet.trim()) {
      setState('error')
      setMessage('Enter an email or a wallet address.')
      return
    }
    if (trimmedEmail && !isValidEmail(trimmedEmail)) {
      setState('error')
      setMessage('That doesn’t look like a real email address.')
      return
    }

    setState('working')
    setMessage('')

    let walletAddress
    try {
      walletAddress = await resolveWalletInput(wallet)
    } catch (err) {
      setState('error')
      setMessage(err.message)
      return
    }

    const { data, error } = await supabase.functions.invoke('subscribe', {
      body: { email: trimmedEmail || null, name: name.trim() || null, walletAddress },
    })
    if (error) {
      // supabase-js puts the raw Response on error.context for a non-2xx
      // function reply — this.data is null in that case, not the JSON body.
      const serverMessage = await error.context
        ?.json()
        .then((body) => body?.error)
        .catch(() => null)
      setState('error')
      setMessage(serverMessage || 'Something went wrong — try again in a moment.')
      return
    }
    setResult(data.alreadyActive ? 'already-active' : data.confirmedByEmail ? 'confirm-email' : 'wallet-only')
    setState('done')
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutron/40 backdrop-blur-[8px]" onClick={onClose}>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="font-display absolute right-6 top-6 text-2xl text-pink-dwarf transition-colors hover:text-neutron"
      >
        ✕
      </button>
      <div
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md rounded-[8px] border border-white/25 bg-supernova p-8 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.5)]"
      >
        {state === 'done' ? (
          <div className="text-center">
            <p className="font-display mb-2 text-xl uppercase tracking-tight text-neutron">
              {result === 'already-active' ? "You're already subscribed" : "You're in"}
            </p>
            <p className="text-sm text-wormhole">
              {result === 'confirm-email' && 'Check your inbox for a confirmation link.'}
              {result === 'wallet-only' && "Thanks — I'll take it from here."}
              {result === 'already-active' && 'No action needed — new posts are already landing in your inbox.'}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="grid gap-4">
            <div>
              <p className="font-display mb-1 text-lg uppercase tracking-tight text-neutron">Subscribe</p>
              <p className="text-sm text-wormhole">Get new posts in your inbox — no spam, unsubscribe any time. Email or wallet, at least one.</p>
            </div>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" className={INPUT_CLASSES} />
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (optional)" className={INPUT_CLASSES} />
            <input
              value={wallet}
              onChange={(e) => setWallet(e.target.value)}
              placeholder="0x wallet or name.eth"
              className={`${INPUT_CLASSES} font-mono`}
            />
            {message && <p className="text-xs text-pink-dwarf">{message}</p>}
            <button type="submit" disabled={state === 'working'} className={buttonClasses('dark', 'w-full')}>
              {state === 'working' ? 'Subscribing...' : 'Subscribe'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
