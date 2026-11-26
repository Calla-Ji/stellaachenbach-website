import { useEffect, useRef, useState } from 'react'

// Chip input with a searchable dropdown of existing categories (192 of them
// across the real posts — far too many for a plain <select> to be "easy to
// choose from") — type to filter, click a suggestion to add it, or press
// Enter/comma on unmatched text to create a new one.
export function CategoryPicker({ value, onChange, suggestions }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    if (!open) return
    function handleClickOutside(event) {
      if (!containerRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  function addCategory(category) {
    const trimmed = category.trim().toLowerCase()
    if (!trimmed || value.includes(trimmed)) return
    onChange([...value, trimmed])
    setQuery('')
  }

  function removeCategory(category) {
    onChange(value.filter((c) => c !== category))
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      if (query.trim()) addCategory(query)
    } else if (event.key === 'Backspace' && !query && value.length) {
      removeCategory(value[value.length - 1])
    }
  }

  const filtered = suggestions
    .filter((c) => !value.includes(c))
    .filter((c) => c.includes(query.trim().toLowerCase()))
    .slice(0, 50)

  return (
    <div ref={containerRef} className="relative">
      <div
        onClick={() => setOpen(true)}
        className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-[4px] border border-neutron/20 px-2 py-1.5 focus-within:border-neutron/40"
      >
        {value.map((category) => (
          <span
            key={category}
            className="font-display flex items-center gap-1 rounded-[3px] bg-neutron/[0.06] px-1.5 py-0.5 text-[11px] uppercase tracking-[0.05em] text-neutron"
          >
            {category}
            <button
              type="button"
              aria-label={`Remove ${category}`}
              onClick={(e) => {
                e.stopPropagation()
                removeCategory(category)
              }}
              className="text-wormhole hover:text-pink-dwarf"
            >
              ×
            </button>
          </span>
        ))}
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={value.length ? '' : 'Add a category...'}
          className="min-w-32 flex-1 text-sm text-neutron outline-none"
        />
      </div>

      {open && filtered.length > 0 && (
        <div className="absolute z-10 mt-1 max-h-60 w-full overflow-y-auto rounded-sm border border-white/25 bg-white/24 shadow-[0_10px_30px_-10px_rgba(19,23,24,0.25)] backdrop-blur-[8px]">
          <div className="flex flex-col divide-y divide-neutron/10 py-1">
            {filtered.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => addCategory(category)}
                className="px-3 py-1.5 text-left text-[11px] uppercase tracking-[0.1em] text-wormhole hover:text-neutron"
              >
                {category}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
