import { useState } from 'react'
import { ADMIN_EMAIL } from '../../lib/adminConfig'
import { supabase } from '../../lib/supabaseClient'

export function AdminLogin() {
  const [status, setStatus] = useState('idle') // idle | sending | sent | error
  const [errorMessage, setErrorMessage] = useState('')

  async function sendMagicLink() {
    setStatus('sending')
    const { error } = await supabase.auth.signInWithOtp({
      email: ADMIN_EMAIL,
      // Belt-and-suspenders on top of "Allow new users to sign up" being off
      // project-wide — this request can never create an account either way.
      options: { emailRedirectTo: `${window.location.origin}/admin`, shouldCreateUser: false },
    })
    if (error) {
      setErrorMessage(error.message)
      setStatus('error')
    } else {
      setStatus('sent')
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-supernova px-6">
      <div className="w-full max-w-sm rounded-[8px] border border-white/25 bg-white/24 p-8 text-center shadow-2xl backdrop-blur-[8px]">
        <p className="font-display mb-2 text-xs uppercase tracking-[0.2em] text-pink-dwarf">// Admin</p>
        <h1 className="font-display mb-6 text-xl uppercase tracking-tight text-neutron">Sign in</h1>

        {status === 'sent' ? (
          <p className="text-sm leading-relaxed text-wormhole">
            Check <span className="text-neutron">{ADMIN_EMAIL}</span> for a sign-in link.
          </p>
        ) : (
          <>
            <p className="mb-6 text-sm leading-relaxed text-wormhole">
              We'll email a one-time sign-in link to <span className="text-neutron">{ADMIN_EMAIL}</span>.
            </p>
            <button
              type="button"
              onClick={sendMagicLink}
              disabled={status === 'sending'}
              className="font-display w-full rounded-[4px] border border-neutron bg-neutron px-4 py-2 text-xs uppercase tracking-[0.1em] text-supernova transition-colors hover:bg-supernova hover:text-neutron disabled:opacity-50"
            >
              {status === 'sending' ? 'Sending...' : 'Send sign-in link'}
            </button>
            {status === 'error' && <p className="mt-4 text-xs text-pink-dwarf">{errorMessage}</p>}
          </>
        )}
      </div>
    </div>
  )
}
