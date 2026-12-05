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

// Matches buttonClasses' real h-10/px-5/text-xs/tracking-[0.15em]
// proportions, not an arbitrary size. font-family is Geist (loaded via the
// email's own <head> link), not the site's --font-display ("AG Stella"),
// which has no reliable way to load in email.
const BUTTON_STYLE =
  'display:inline-block;background-color:#131718;color:#FEE6EA;text-decoration:none;font-weight:700;font-size:12px;line-height:16px;letter-spacing:1.8px;text-transform:uppercase;padding:12px 20px;border:1px solid #FEE6EA;border-radius:4px;font-family:Geist,Helvetica,Arial,sans-serif;'

// A styled CTA button, e.g. linking out to a post — matches buttonClasses'
// "dark" variant via real inline styles, since that's what a sent email
// needs instead of a CSS class.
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

// No email client can play video (iframe/video embeds are blocked
// universally), so this stores just a video ID and renders a clickable
// thumbnail instead. addNodeView shows a real playable embed only in the
// browser editor, for Stella's own convenience while composing — renderHTML
// is the only thing that ends up in body_html (see save() in
// NewsletterEditor).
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
  // mqdefault.jpg is the smallest YouTube thumbnail that's genuinely 16:9
  // (hqdefault/sddefault are letterboxed on a 4:3 canvas) and, unlike
  // maxresdefault, guaranteed to exist for every video — no fallback or
  // cropping needed. An earlier version cropped via a position:absolute
  // aspect-ratio box anyway; Gmail strips `position` from inline styles
  // entirely, which left a large blank gap instead of a cropped image.
  // The play-icon overlay uses the classic email technique for layering one
  // image over another — a <td background> with a centered foreground
  // <img> — since it needs no positioning context at all (the `background`
  // attribute is the older fallback every client honors at minimum).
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

// `li::marker { color }` (the first attempt at pink bullets/numbers) isn't
// reliably supported in email — a real Gmail test showed no bullet/number
// at all. Plain `color` on the <li> itself reliably colors the marker
// everywhere, but also colors the text (a <li>'s color is one value), so
// the text is re-wrapped in its own span to force it back to dark.
const PinkMarkerListItem = ListItem.extend({
  renderHTML({ HTMLAttributes }) {
    return ['li', mergeAttributes(HTMLAttributes, { style: 'color:#FF99D8;' }), ['span', { style: 'color:#131718;' }, 0]]
  },
})

// Checklist checkbox. First attempt used a real <input type="checkbox">
// styled with accent-color — unsupported in Gmail, so it showed no color at
// all. Replaced with a plain bordered span; the checkmark is a hosted PNG
// via background-image (not a data-URI, an unconfirmed code path in Gmail,
// or a Unicode glyph — the YouTube link's "▶" rendered as an unexpected
// emoji, so a literal check character risked the same).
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

// Multiple images side by side, via a real <table> (one <td> per image) —
// the blog editor's CSS-grid Gallery isn't reliable in email. Stores image
// URLs as a plain attribute array (an atom node, not real child nodes),
// since ProseMirror only supports one content hole per node, not a dynamic
// number of per-image cells.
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

// A styled "callout" box, modeled on the blog editor's collapsible Details
// block — but it can't actually collapse here, since that depends on JS
// (BlogPost.jsx's click listener) and email can't run JS at all. Summary and
// content both render always-visible instead, in the editor and the sent
// email alike.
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

// Deliberately restricted vs. the blog editor's extension set (src/lib/
// tiptap/extensions.js) — only block types that render reliably in email.
// No font/color controls at all, matching "my aesthetics, hardcoded" — a
// content editor within a brand-locked template, not a design tool.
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
