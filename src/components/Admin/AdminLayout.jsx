import { NavLink } from 'react-router-dom'
import { supabase } from '../../lib/supabaseClient'

const TABS = [
  { to: '/admin', label: 'Posts', end: true },
  { to: '/admin/subscribers', label: 'Subscribers', soon: true },
  { to: '/admin/newsletter', label: 'Newsletter', soon: true },
]

export function AdminLayout({ children }) {
  return (
    <div className="flex min-h-screen bg-supernova">
      <aside className="flex w-56 shrink-0 flex-col border-r border-neutron/10 px-6 py-10">
        <p className="font-display mb-6 text-xs uppercase tracking-[0.2em] text-pink-dwarf">// Admin</p>
        <nav className="flex flex-col gap-4">
          {TABS.map((tab) =>
            tab.soon ? (
              <span
                key={tab.to}
                className="font-display flex items-center gap-1.5 text-sm uppercase tracking-tight text-wormhole/50"
              >
                {tab.label}
                <span className="rounded-[3px] border border-dashed border-wormhole/40 px-1 text-[9px] tracking-[0.1em] text-wormhole/60">
                  Soon
                </span>
              </span>
            ) : (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  `font-display text-sm uppercase tracking-tight transition-colors ${
                    isActive ? 'text-neutron' : 'text-wormhole hover:text-neutron'
                  }`
                }
              >
                {tab.label}
              </NavLink>
            ),
          )}
        </nav>
        <button
          type="button"
          onClick={() => supabase.auth.signOut()}
          className="font-display mt-auto self-start rounded-[4px] border border-neutron px-3 py-1.5 text-xs uppercase tracking-[0.1em] text-neutron transition-colors hover:bg-neutron hover:text-supernova"
        >
          Sign out
        </button>
      </aside>
      <main className="flex-1">
        <div className="mx-auto max-w-5xl px-6 py-20">{children}</div>
      </main>
    </div>
  )
}
