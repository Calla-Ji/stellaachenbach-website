import { useEffect, useRef, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { supabase } from '../../lib/supabaseClient'

const TABS = [
  { to: '/admin', label: 'Post Overview', end: true },
  { to: '/admin/posts/new', label: 'New Post' },
  { to: '/admin/subscribers', label: 'Subscribers', soon: true },
  { to: '/admin/newsletter', label: 'Newsletter', soon: true },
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
  const headerRef = useRef(null)
  const [headerHeight, setHeaderHeight] = useState(0)

  // Measured rather than hardcoded so anything docking below the header
  // (e.g. the post editor's sticky toolbar) stays pixel-exact even if the
  // header's own height ever changes (font load, responsive padding, etc.).
  useEffect(() => {
    const header = headerRef.current
    if (!header) return
    const observer = new ResizeObserver(([entry]) => setHeaderHeight(entry.contentRect.height))
    observer.observe(header)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="flex min-h-screen flex-col bg-supernova" style={{ '--admin-header-h': `${headerHeight}px` }}>
      {/* Same sticky glass header as the public blog's Nav.jsx. */}
      <header ref={headerRef} className="sticky top-0 z-30 border-b border-white/25 bg-white/24 backdrop-blur-[8px]">
        <div className="flex w-full items-center justify-between gap-2 px-4 py-4 sm:gap-6 sm:px-10">
          <span className="font-display shrink-0 text-sm font-medium uppercase tracking-[0.15em] text-pink-dwarf sm:text-base sm:tracking-[0.2em]">
            // Admin
          </span>
          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            className="font-display shrink-0 rounded-[4px] border border-neutron bg-supernova px-2.5 py-1.5 text-xs uppercase tracking-[0.05em] text-neutron transition-colors hover:bg-neutron hover:text-supernova sm:px-4 sm:tracking-[0.1em]"
          >
            Sign out
          </button>
        </div>
      </header>

      <div className="flex flex-1">
        <aside
          className={`flex shrink-0 flex-col border-r border-neutron/10 py-6 transition-[width] duration-200 ${
            collapsed ? 'w-12 items-center px-2' : 'w-56 px-6'
          }`}
        >
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="mb-6 flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border border-neutron/20 text-neutron transition-colors hover:border-neutron/40"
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
        <main className="flex-1">
          <div className="mx-auto max-w-5xl px-6 py-20">{children}</div>
        </main>
      </div>
    </div>
  )
}
