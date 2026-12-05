import { mergeAttributes, Node } from '@tiptap/core'
import { Image } from '@tiptap/extension-image'
import { ListItem, TaskItem as BaseTaskItem, TaskList as BaseTaskList } from '@tiptap/extension-list'
import Placeholder from '@tiptap/extension-placeholder'
import { Table } from '@tiptap/extension-table'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'
import TableRow from '@tiptap/extension-table-row'
import StarterKit from '@tiptap/starter-kit'

const YOUTUBE_ID_RE = /^[\w-]{11}$/
const YOUTUBE_URL_RE = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/

export function extractYoutubeId(input) {
  const trimmed = input.trim()
  if (YOUTUBE_ID_RE.test(trimmed)) return trimmed
  const match = trimmed.match(YOUTUBE_URL_RE)
  return match ? match[1] : null
}

// Matches buttonClasses' real proportions (h-10/px-5/text-xs/tracking-
// [0.15em]) rather than an arbitrary size — this used to run noticeably
// bigger than every other button on the site. font-family is Geist (the
// email's own body font, loaded via the <head> Google Fonts link) rather
// than the site's actual --font-display ("AG Stella"), since a custom,
// non-Google-Fonts face has no reliable way to load in email at all.
const BUTTON_STYLE =
  'display:inline-block;background-color:#131718;color:#FEE6EA;text-decoration:none;font-weight:700;font-size:12px;line-height:16px;letter-spacing:1.8px;text-transform:uppercase;padding:12px 20px;border:1px solid #FEE6EA;border-radius:4px;font-family:Geist,Helvetica,Arial,sans-serif;'

// A styled CTA button, e.g. linking out to a post — renderHTML produces the
// exact same bordered/filled pill style used everywhere else (buttonClasses'
// "dark" variant), as real inline styles rather than CSS classes, since
// that's what the sent email actually needs.
const CtaButton = Node.create({
  name: 'ctaButton',
  group: 'block',
  atom: true,
  addAttributes() {
    return {
      href: { default: null },
      label: { default: 'Read Now' },
    }
  },
  parseHTML() {
    return [{ tag: 'a[data-type="cta-button"]' }]
  },
  renderHTML({ node, HTMLAttributes }) {
    return ['a', mergeAttributes(HTMLAttributes, { 'data-type': 'cta-button', href: node.attrs.href, style: BUTTON_STYLE }), node.attrs.label]
  },
  addNodeView() {
    return ({ node, getPos, editor }) => {
      const dom = document.createElement('div')
      dom.style.margin = '8px 0'
      dom.contentEditable = 'false'
      const link = document.createElement('a')
      link.textContent = node.attrs.label
      link.title = 'Click to edit this button'
      link.style.cssText = `${BUTTON_STYLE}cursor:pointer;`
      link.addEventListener('click', (event) => {
        event.preventDefault()
        const label = window.prompt('Button text', node.attrs.label)
        if (label === null) return
        const href = window.prompt('Button link URL', node.attrs.href || 'https://')
        if (href === null || typeof getPos !== 'function') return
        editor
          .chain()
          .focus()
          .command(({ tr }) => {
            tr.setNodeMarkup(getPos(), undefined, { label, href })
            return true
          })
          .run()
      })
      dom.appendChild(link)
      return { dom }
    }
  },
})

// Videos can't actually play inside any email client (no client supports
// iframe/video playback — a universal limitation, not a per-client bug to
// work around), so this stores just a video ID and renders a clickable
// thumbnail + "Watch on YouTube" link instead. The editor view shows a real
// playable embed for Stella's own convenience while composing — that
// addNodeView is only ever shown in the browser-based editor, never in what
// actually gets emailed (renderHTML is the only thing that ends up in
// body_html, see save() in NewsletterEditor).
const YoutubeLink = Node.create({
  name: 'youtubeLink',
  group: 'block',
  atom: true,
  addAttributes() {
    return { videoId: { default: null } }
  },
  parseHTML() {
    return [{ tag: 'div[data-type="youtube-link"]' }]
  },
  // Researched properly rather than guessed twice: YouTube's hqdefault/
  // sddefault thumbnails are baked onto a 4:3 canvas with black letterbox
  // bars above/below any real 16:9 video — mqdefault (and maxresdefault,
  // when it exists) are the only sizes that are genuinely 16:9 with no
  // bars, but mqdefault is guaranteed to exist for every public video,
  // unlike maxresdefault, so no fallback logic is even needed: mqdefault
  // alone is already correctly 16:9.
  //
  // The first fix wrapped this in a padding-top:56.25% box with the <img>
  // absolutely positioned inside it, to crop as a second safety net. That
  // backfired badly in Gmail: Gmail's sanitizer strips `position` from
  // inline styles outright, so the image fell back to a normal block
  // element below the now-unfilled padded box instead of filling it,
  // producing exactly the large blank gap Stella saw. Since mqdefault
  // doesn't actually need cropping, no overlay trick was needed for that.
  //
  // The play-icon overlay (replacing a separate "Watch on YouTube" text
  // link) can't reuse that same position:absolute technique for the same
  // reason it just failed. Email's actual bulletproof way to lay one image
  // over another is much older: a <td background="..."> with a foreground
  // <img> centered inside the same cell via align/valign — this has been
  // the standard email technique for exactly this (banner text/icon over a
  // photo) since long before CSS positioning was usable in email at all,
  // because it needs no positioning context whatsoever. background-size is
  // included for clients that render it (stretches the thumbnail to fill
  // the fixed-height cell); the plain `background` attribute is the much
  // older fallback every client honors at minimum.
  renderHTML({ node }) {
    const id = node.attrs.videoId
    const url = `https://www.youtube.com/watch?v=${id}`
    const thumbnailUrl = `https://img.youtube.com/vi/${id}/mqdefault.jpg`
    return [
      'a',
      { href: url, style: 'display:block;text-decoration:none;margin:0 0 16px;' },
      [
        'table',
        { role: 'presentation', width: '100%', cellpadding: '0', cellspacing: '0', style: 'width:100%;' },
        [
          'tr',
          {},
          [
            'td',
            {
              align: 'center',
              valign: 'middle',
              height: '288',
              background: thumbnailUrl,
              style: `height:288px;background-image:url('${thumbnailUrl}');background-size:cover;background-position:center;background-repeat:no-repeat;border-radius:4px;`,
            },
            [
              'img',
              {
                // A ?v= query bump forces Gmail's own image proxy/cache
                // (keyed by URL, not content) to refetch — without it, a
                // stable filename at a changed-content URL keeps serving
                // whatever bytes Gmail first cached for it.
                src: 'https://stellaachenbach.com/brand/play-icon.png?v=2',
                alt: 'Play video',
                width: '64',
                height: '64',
                style: 'display:inline-block;border:0;',
              },
            ],
          ],
        ],
      ],
    ]
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div')
      dom.contentEditable = 'false'
      dom.style.cssText = 'position:relative;aspect-ratio:16/9;border-radius:4px;overflow:hidden;margin:8px 0;background:#131718;'
      if (node.attrs.videoId && YOUTUBE_ID_RE.test(node.attrs.videoId)) {
        const iframe = document.createElement('iframe')
        iframe.src = `https://www.youtube-nocookie.com/embed/${node.attrs.videoId}`
        iframe.style.cssText = 'width:100%;height:100%;border:0;'
        iframe.title = 'YouTube video'
        dom.appendChild(iframe)
      }
      return { dom }
    }
  },
})

// `li::marker { color }` (the first attempt at pink bullets/numbers) relies
// on the CSS ::marker pseudo-element, which isn't reliably supported across
// email clients — on a real test send in Gmail neither the bullet nor the
// number showed up at all, not just in the wrong color. `color` set
// directly on the <li> itself is far older, plainer CSS that reliably
// colors the native marker in effectively every renderer — the tradeoff is
// that marker color and text color can't differ that way (a <li>'s color
// is one value), so the actual text is wrapped in its own span forcing it
// back to the body's dark color, leaving only the marker glyph pink.
const PinkMarkerListItem = ListItem.extend({
  renderHTML({ HTMLAttributes }) {
    return ['li', mergeAttributes(HTMLAttributes, { style: 'color:#FF99D8;' }), ['span', { style: 'color:#131718;' }, 0]]
  },
})

// Same checklist block as the blog post editor (src/lib/tiptap/
// extensions.js) — a real <input type="checkbox"> (disabled, so it can't
// be toggled from inside a sent email, just shows its checked/unchecked
// state).
//
// First attempt used a real <input type="checkbox"> styled with
// accent-color — same failure mode as object-fit/position/::marker before
// it: accent-color is modern CSS and Gmail doesn't render it, so the
// checkbox showed with no pink at all. Replaced with a plain bordered span
// standing in for the box. The checkmark itself is a hosted PNG referenced
// via background-image — the same background-image + https url technique
// already confirmed working for the YouTube thumbnail overlay — rather
// than a data-URI (an unconfirmed, separately-sanitized code path in
// Gmail) or a Unicode glyph (the YouTube link's "▶" rendered as an
// unexpected emoji, so a literal check character risked the same).
const CHECKBOX_BASE_STYLE =
  'display:inline-block;width:14px;height:14px;margin-right:8px;vertical-align:middle;border:2px solid #FF99D8;border-radius:2px;background-repeat:no-repeat;background-position:center;background-size:10px 10px;'
const NewsletterTaskItem = BaseTaskItem.extend({
  renderHTML({ node, HTMLAttributes }) {
    const checked = node.attrs.checked
    const boxStyle = `${CHECKBOX_BASE_STYLE}background-color:${checked ? '#FF99D8' : 'transparent'};${
      checked ? "background-image:url('https://stellaachenbach.com/brand/check-icon.png?v=2');" : ''
    }`
    return [
      'li',
      mergeAttributes(HTMLAttributes, { 'data-checked': node.attrs.checked }),
      ['span', { style: boxStyle }],
      ['span', { style: 'color:#131718;' }, 0],
    ]
  },
})

// Multiple images side by side — the blog editor's Gallery achieves this
// with a plain CSS grid div, which isn't reliable in email (same class of
// problem as flex/position everywhere else in this file). A real <table>
// with one <td> per image is the one layout mechanism that's always worked
// in email (it predates CSS entirely), so this stores the image URLs as a
// plain attribute array (an atom node, not real child nodes) and builds the
// row by hand in renderHTML — simpler and more reliable than trying to
// route a dynamic number of per-image cells through ProseMirror's generic
// single content-hole mechanism.
const Gallery = Node.create({
  name: 'gallery',
  group: 'block',
  atom: true,
  addAttributes() {
    return { images: { default: [] } }
  },
  parseHTML() {
    return [{ tag: 'table[data-type="gallery"]' }]
  },
  renderHTML({ node }) {
    const images = node.attrs.images || []
    const cellWidth = `${Math.floor(100 / Math.max(images.length, 1))}%`
    return [
      'table',
      { 'data-type': 'gallery', role: 'presentation', width: '100%', cellpadding: '0', cellspacing: '0', style: 'width:100%;margin:0 0 16px;' },
      [
        'tr',
        {},
        ...images.map((src) => [
          'td',
          { width: cellWidth, valign: 'top', style: 'padding:0 4px;' },
          ['img', { src, alt: '', style: 'display:block;width:100%;height:auto;border-radius:4px;border:1px solid rgba(19,23,24,0.1);' }],
        ]),
      ],
    ]
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div')
      dom.contentEditable = 'false'
      dom.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:8px;margin:8px 0;'
      ;(node.attrs.images || []).forEach((src) => {
        const img = document.createElement('img')
        img.src = src
        img.style.cssText = 'display:block;width:100%;height:auto;border-radius:4px;'
        dom.appendChild(img)
      })
      return { dom }
    }
  },
})

// A styled "callout" block for calling out a side note — modeled on the
// blog editor's collapsible Details/DetailsSummary/DetailsContent, but it
// can't actually collapse here: that feature depends on JavaScript (a click
// listener BlogPost.jsx attaches after the page loads) to toggle it open and
// closed, and email cannot run JavaScript at all — a harder, more total
// restriction than even the video limitation. So this renders the summary
// and content both always visible, in the editor and in the sent email
// alike, styled as a bordered box rather than implying an interaction that
// doesn't exist once it's actually emailed.
const Callout = Node.create({
  name: 'details',
  group: 'block',
  content: 'detailsSummary detailsContent',
  parseHTML() {
    return [{ tag: 'div[data-type="details"]' }]
  },
  renderHTML() {
    return ['div', { 'data-type': 'details', style: 'border:1px solid rgba(19,23,24,0.15);border-radius:4px;margin:0 0 16px;overflow:hidden;' }, 0]
  },
})

const CalloutSummary = Node.create({
  name: 'detailsSummary',
  content: 'inline*',
  parseHTML() {
    return [{ tag: 'p[data-type="detailsSummary"]' }]
  },
  renderHTML() {
    return [
      'p',
      {
        'data-type': 'detailsSummary',
        style:
          'margin:0;padding:12px 16px;background-color:#FF99D8;font-family:Geist,Helvetica,Arial,sans-serif;font-weight:700;font-size:13px;letter-spacing:0.5px;text-transform:uppercase;color:#131718;',
      },
      0,
    ]
  },
})

const CalloutContent = Node.create({
  name: 'detailsContent',
  content: 'block+',
  parseHTML() {
    return [{ tag: 'div[data-type="detailsContent"]' }]
  },
  renderHTML() {
    return ['div', { 'data-type': 'detailsContent', style: 'padding:16px;' }, 0]
  },
})

// Deliberately restricted compared to the blog post editor's extension set
// (src/lib/tiptap/extensions.js) — only block types that actually render
// reliably across email clients: paragraphs, headings, bold/italic, links,
// blockquotes, images, lists (including checklists), dividers, tables,
// multi-image galleries, a callout box, plus the two custom nodes above
// (button, YouTube-as-thumbnail). No font/color controls at all, matching
// "my aesthetics, hardcoded" — this is a content editor within a
// brand-locked template, not a design tool.
export const newsletterEditorExtensions = [
  StarterKit.configure({
    codeBlock: false,
    code: false,
    strike: false,
    underline: false,
    listItem: false,
    heading: { levels: [2, 3, 4] },
  }),
  PinkMarkerListItem,
  BaseTaskList.configure({ HTMLAttributes: { class: 'task-list' } }),
  NewsletterTaskItem.configure({ nested: true, HTMLAttributes: { class: 'task-list-item' } }),
  Image,
  Table.configure({ resizable: false, HTMLAttributes: { class: 'nl-table' } }),
  TableRow,
  TableHeader,
  TableCell,
  Gallery,
  Callout,
  CalloutSummary,
  CalloutContent,
  CtaButton,
  YoutubeLink,
  Placeholder.configure({ placeholder: 'Write your newsletter...' }),
]
