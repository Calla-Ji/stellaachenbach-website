// The single pill-button look used everywhere on the site — originally
// ReadNowButton's own style, now the shared "Button" treatment for every
// standalone action (admin included), so a button is the same size and
// weight whether it says "Read Now", "Publish now", or "Add subscriber".
// `light` is for sitting on a dark photo backdrop; `dark` starts
// pre-inverted for a plain supernova page background (every admin screen,
// and most of the public site); `danger` is `dark`'s pink-dwarf counterpart
// for destructive actions (trash, delete, unsubscribe-for-good).
export const BUTTON_BASE =
  'font-display inline-flex h-10 items-center justify-center whitespace-nowrap rounded-[4px] border border-current px-5 text-xs uppercase tracking-[0.15em] transition-colors disabled:pointer-events-none disabled:opacity-50'

export const BUTTON_VARIANTS = {
  light: 'bg-supernova text-neutron hover:bg-neutron hover:text-supernova active:bg-neutron active:text-supernova',
  dark: 'bg-neutron text-supernova hover:bg-supernova hover:text-neutron active:bg-supernova active:text-neutron',
  danger: 'bg-supernova text-pink-dwarf hover:bg-pink-dwarf hover:text-supernova active:bg-pink-dwarf active:text-supernova',
}

export function buttonClasses(variant = 'light', className = '') {
  return `${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${className}`.trim()
}
