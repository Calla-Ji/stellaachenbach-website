import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { buttonClasses } from '../../lib/buttonStyles'
import { supabase } from '../../lib/supabaseClient'

const TABS = [
  { to: '/admin', label: 'Post Overview', end: true },
  { to: '/admin/posts/new', label: 'New Post' },
  { to: '/admin/analytics', label: 'Analytics' },
  { to: '/admin/subscribers', label: 'Subscribers' },
  { to: '/admin/newsletter', label: 'Newsletter Overview', end: true },
  { to: '/admin/newsletter/new', label: 'New Newsletter' },
]

// Same chevron language as Nav.jsx's TopicDropdown arrow — plain stroke,
// no fill, rotated rather than swapped for a mirrored icon.
function ChevronIcon({ pointingRight }) {
  return (
    <svg
      width="9"
      height="9"
      viewBox="0 0 10 10"
      style={{ transform: pointingRight ? 'rotate(-90deg)' : 'rotate(90deg)' }}
    >
      <path d="M1 3l4 4 4-4" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function AdminLayout({ children }) {
  const [collapsed, setCollapsed] = useState(false)

  return (
    // h-screen + the header as a plain shrink-0 flex item (not sticky) means
    // the header structurally never scrolls — only `main` below does, via
    // its own overflow-y-auto. That makes the editor toolbar's `sticky
    // top: 0` inside main correct by construction: it sticks to the top of
    // main's own scrollport, which already starts right below the header,
    // with no header-height measurement/calc needed at all.
    <div className="flex h-screen flex-col bg-supernova">
      {/* Same glass look as the public blog's Nav.jsx, but not sticky here — see above. */}
      <header className="z-30 shrink-0 border-b border-white/25 bg-white/24 backdrop-blur-[8px]">
        <div className="flex w-full items-center justify-between gap-2 px-4 py-4 sm:gap-6 sm:px-10">
          <span className="font-display shrink-0 text-sm font-medium uppercase tracking-[0.15em] text-pink-dwarf sm:text-base sm:tracking-[0.2em]">
            // Admin
          </span>
          <button type="button" onClick={() => supabase.auth.signOut()} className={buttonClasses('dark', 'shrink-0')}>
            Sign out
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Same horizontal padding as the header (px-4 sm:px-10) so the
            chevron and nav labels line up under "// Admin" instead of
            sitting further left than it. Width bumped from w-56 to w-64 to
            keep the same amount of room for labels like "Post Overview"
            now that more of that width goes to padding. */}
        <aside
          className={`flex shrink-0 flex-col overflow-y-auto border-r border-neutron py-6 transition-[width] duration-200 ${
            collapsed ? 'w-12 items-center px-2' : 'w-64 px-4 sm:px-10'
          }`}
        >
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="mb-6 flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border border-neutron text-neutron transition-colors hover:bg-neutron/10"
          >
            <ChevronIcon pointingRight={collapsed} />
          </button>

          {!collapsed && (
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
          )}
        </aside>
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-5xl px-6 py-20">{children}</div>
        </main>
      </div>
    </div>
  )
}
