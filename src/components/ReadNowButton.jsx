import { Link } from 'react-router-dom'
import { buttonClasses } from '../lib/buttonStyles'

// Shared across every blog card (pinned hero, list rows, and anywhere else a
// post gets linked to, e.g. the Worlds cloth gallery) — colors invert
// (supernova/neutron swap) on hover and while held down, not just dimmed.
// `variant="light"` (default) is for sitting on a dark photo backdrop;
// `variant="dark"` starts pre-inverted for a plain supernova page
// background, where a light-on-light button would be unreadable at rest.
export function ReadNowButton({ slug, variant = 'light', className = '', style }) {
  return (
    <Link to={`/blog/${slug}`} target="_blank" rel="noopener noreferrer" style={style} className={buttonClasses(variant, className)}>
      Read Now
    </Link>
  )
}
