import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { buttonClasses } from '../lib/buttonStyles'

const REDIRECT_DELAY_MS = 4000

// Landed on after clicking a link from the confirm-subscriber or unsubscribe
// Edge Functions — both perform their DB update server-side first, then
// redirect here with ?ok=1/0 rather than returning bare JSON/HTML from the
// function itself, so this reads like a real page on the site either way.
// Auto-forwards to the blog after a few seconds (with a visible countdown
// and an immediate manual option) rather than leaving someone stranded on a
// bare confirmation page with nowhere obvious to go next.
const COPY = {
  confirmed: {
    ok: { title: "You're confirmed", body: 'New posts will land in your inbox from now on.' },
    error: { title: "That link didn't work", body: "It may have already been used, or isn't valid anymore — try subscribing again." },
  },
  unsubscribed: {
    ok: { title: "You're unsubscribed", body: "You won't get any more emails from this list." },
    error: { title: "That link didn't work", body: "It may have already been used, or isn't valid anymore." },
  },
}

export function SubscribeStatus({ kind }) {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const ok = searchParams.get('ok') !== '0'
  const copy = COPY[kind][ok ? 'ok' : 'error']
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(REDIRECT_DELAY_MS / 1000))

  useEffect(() => {
    const redirectTimeout = setTimeout(() => navigate('/blog'), REDIRECT_DELAY_MS)
    const tick = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000)
    return () => {
      clearTimeout(redirectTimeout)
      clearInterval(tick)
    }
  }, [navigate])

  return (
    <section className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-6 text-center">
      <p className="font-display mb-3 text-2xl uppercase tracking-tight text-neutron">{copy.title}</p>
      <p className="mb-2 text-sm text-wormhole">{copy.body}</p>
      <p className="mb-6 text-xs text-wormhole/70">Taking you to the blog in {secondsLeft}...</p>
      <Link to="/blog" className={buttonClasses('dark')}>
        Go now
      </Link>
    </section>
  )
}
