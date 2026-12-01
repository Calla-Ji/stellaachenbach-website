import { useEffect, useRef, useState } from 'react'

// The site's content pillars — the "Pillar | Title" prefix Nav.jsx's topic
// filter and the "// pillar" badge (splitCategoryFromTitle, postTitle.js)
// both parse back out of the post's own title. Distinct from `categories`
// (the `categories` DB column), which is really a free-form tags list, not
// this small fixed set — confirmed against all 30 real posts.
const PILLARS = ['BTS', 'Event', 'Gaming', 'Journaling', 'Resources', 'Review']

// Brand glass/backdrop-blur dropdown, same vocabulary as CategoryPicker's
// suggestion list — a native <select> can't be restyled consistently across
// browsers, which read as "clunky" next to the rest of this panel.
export function PillarPicker({ value, onChange }) {
  const [open, setOpen] = useState(false)
  const [customMode, setCustomMode] = useState(Boolean(value) && !PILLARS.includes(value))
  const containerRef = useRef(null)

  useEffect(() => {
    if (value && !PILLARS.includes(value)) setCustomMode(true)
  }, [value])

  useEffect(() => {
    if (!open) return
    function handleClickOutside(event) {
      if (!containerRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  function selectPillar(pillar) {
    onChange(pillar)
    setCustomMode(false)
    setOpen(false)
  }

  if (customMode) {
    return (
      <div className="flex shrink-0 items-center gap-1.5">
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Custom pillar"
          autoFocus
          className="font-display w-32 rounded-[4px] border border-neutron/20 px-2 py-1.5 text-xs uppercase tracking-[0.1em] text-neutron outline-none focus:border-neutron/40"
        />
        <button
          type="button"
          onClick={() => selectPillar('')}
          aria-label="Back to pillar list"
          className="text-wormhole hover:text-pink-dwarf"
        >
          ×
        </button>
      </div>
    )
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="font-display flex items-center gap-1.5 rounded-[4px] border border-neutron/20 px-2 py-1.5 text-xs uppercase tracking-[0.1em] text-neutron outline-none hover:border-neutron/40 focus:border-neutron/40"
      >
        {value || 'No pillar'}
        <span className="text-[9px] text-wormhole">▾</span>
      </button>

      {open && (
        <div className="absolute z-10 mt-1 w-40 overflow-hidden rounded-sm border border-white/25 bg-white/24 shadow-[0_10px_30px_-10px_rgba(19,23,24,0.25)] backdrop-blur-[8px]">
          <div className="flex flex-col divide-y divide-neutron/10 py-1">
            <button
              type="button"
              onClick={() => selectPillar('')}
              className={`px-3 py-1.5 text-left text-[11px] uppercase tracking-[0.1em] ${value === '' ? 'text-neutron' : 'text-wormhole hover:text-neutron'}`}
            >
              No pillar
            </button>
            {PILLARS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => selectPillar(p)}
                className={`px-3 py-1.5 text-left text-[11px] uppercase tracking-[0.1em] ${value === p ? 'text-neutron' : 'text-wormhole hover:text-neutron'}`}
              >
                {p}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCustomMode(true)}
              className="px-3 py-1.5 text-left text-[11px] uppercase tracking-[0.1em] text-pink-dwarf hover:text-neutron"
            >
              Custom...
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
