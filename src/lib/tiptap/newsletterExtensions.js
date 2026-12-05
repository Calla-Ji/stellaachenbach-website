import { mergeAttributes, Node } from '@tiptap/core'
import { Image } from '@tiptap/extension-image'
import Placeholder from '@tiptap/extension-placeholder'
import StarterKit from '@tiptap/starter-kit'

const YOUTUBE_ID_RE = /^[\w-]{11}$/
const YOUTUBE_URL_RE = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/

export function extractYoutubeId(input) {
  const trimmed = input.trim()
  if (YOUTUBE_ID_RE.test(trimmed)) return trimmed
  const match = trimmed.match(YOUTUBE_URL_RE)
  return match ? match[1] : null
}

const BUTTON_STYLE =
  'display:inline-block;background-color:#131718;color:#FEE6EA;text-decoration:none;font-weight:700;font-size:13px;letter-spacing:1.5px;text-transform:uppercase;padding:16px 28px;border-radius:4px;font-family:Geist,Helvetica,Arial,sans-serif;'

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
  // unlike maxresdefault. The outer div + padding-top:56.25% + absolutely
  // positioned, object-fit:cover img is the standard "bulletproof" email
  // aspect-ratio box (modern `aspect-ratio` CSS isn't reliably supported in
  // older email clients; this percentage-padding technique is) — a second,
  // belt-and-suspenders layer against letterboxing even if a specific video
  // somehow isn't true 16:9. Dropped the "▶" prefix on the link text — on
  // Stella's own test send it rendered as a large colorful emoji glyph
  // rather than a plain triangle, not the plain icon intended.
  renderHTML({ node }) {
    const id = node.attrs.videoId
    const url = `https://www.youtube.com/watch?v=${id}`
    return [
      'div',
      { 'data-type': 'youtube-link' },
      [
        'a',
        { href: url, style: 'display:block;text-decoration:none;margin:0 0 8px;' },
        [
          'div',
          { style: 'position:relative;width:100%;padding-top:56.25%;border-radius:4px;overflow:hidden;background-color:#131718;' },
          [
            'img',
            {
              src: `https://img.youtube.com/vi/${id}/mqdefault.jpg`,
              alt: 'Video thumbnail',
              style: 'position:absolute;top:0;left:0;display:block;width:100%;height:100%;object-fit:cover;',
            },
          ],
        ],
      ],
      [
        'a',
        {
          href: url,
          style:
            'display:inline-block;font-family:Geist,Helvetica,Arial,sans-serif;font-weight:700;font-size:13px;letter-spacing:1px;text-transform:uppercase;color:#131718;text-decoration:none;',
        },
        'Watch on YouTube',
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

// Deliberately restricted compared to the blog post editor's extension set
// (src/lib/tiptap/extensions.js) — only block types that actually render
// reliably across email clients: paragraphs, one heading level, bold/
// italic, links, blockquotes, images, lists, dividers, plus the two custom
// nodes above (button, YouTube-as-thumbnail). No tables, galleries, or
// collapsible sections — none of those survive real email HTML, confirmed
// repeatedly while building the confirmation email. A single fixed heading
// level (rather than the blog's 2/3/4) and no font/color controls at all,
// matching "my aesthetics, hardcoded" — this is a content editor within a
// brand-locked template, not a design tool.
export const newsletterEditorExtensions = [
  StarterKit.configure({
    codeBlock: false,
    code: false,
    strike: false,
    underline: false,
    heading: { levels: [2] },
  }),
  Image,
  CtaButton,
  YoutubeLink,
  Placeholder.configure({ placeholder: 'Write your newsletter...' }),
]
