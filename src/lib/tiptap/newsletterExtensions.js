import { mergeAttributes, Node } from '@tiptap/core'
import { Image } from '@tiptap/extension-image'
import { ListItem, TaskItem as BaseTaskItem, TaskList as BaseTaskList } from '@tiptap/extension-list'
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
  // unlike maxresdefault, so no fallback logic is even needed: mqdefault
  // alone is already correctly 16:9.
  //
  // The first fix wrapped this in a padding-top:56.25% box with the <img>
  // absolutely positioned inside it, to crop as a second safety net. That
  // backfired badly in Gmail: Gmail's sanitizer strips `position` from
  // inline styles outright, so the image fell back to a normal block
  // element below the now-unfilled padded box instead of filling it,
  // producing exactly the large blank gap Stella saw. Since mqdefault
  // doesn't actually need cropping, the fix is just not adding fragile
  // CSS on top of an already-correct image.
  //
  // Dropped the "▶" prefix on the link text too — on a real test send it
  // rendered as a large colorful emoji glyph rather than a plain triangle.
  renderHTML({ node }) {
    const id = node.attrs.videoId
    const url = `https://www.youtube.com/watch?v=${id}`
    return [
      'div',
      { 'data-type': 'youtube-link' },
      [
        'a',
        { href: url, style: 'display:block;text-decoration:none;margin:0 0 8px;' },
        ['img', { src: `https://img.youtube.com/vi/${id}/mqdefault.jpg`, alt: 'Video thumbnail', style: 'display:block;width:100%;height:auto;' }],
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
// state) rather than a text glyph, since any Unicode box/check character
// risks the same "renders as an unexpected emoji on some platform" problem
// already hit with the YouTube link's "▶". Checkbox color matches the rest
// of the site's checkbox styling (accent-color, see .checkbox-pink/
// .prose-blog .task-list-item input in index.css) — some very old clients
// may strip the input entirely, which just leaves the text with no marker,
// a plain fallback rather than a broken one.
const NewsletterTaskItem = BaseTaskItem.extend({
  renderHTML({ node, HTMLAttributes }) {
    return [
      'li',
      mergeAttributes(HTMLAttributes, { 'data-checked': node.attrs.checked }),
      ['label', {}, ['input', { type: 'checkbox', disabled: 'disabled', checked: node.attrs.checked ? 'checked' : null, style: 'accent-color:#FF99D8;margin-right:8px;' }]],
      ['span', { style: 'color:#131718;' }, 0],
    ]
  },
})

// Deliberately restricted compared to the blog post editor's extension set
// (src/lib/tiptap/extensions.js) — only block types that actually render
// reliably across email clients: paragraphs, one heading level, bold/
// italic, links, blockquotes, images, lists (including checklists),
// dividers, plus the two custom nodes above (button, YouTube-as-thumbnail).
// No tables, galleries, or collapsible sections — none of those survive
// real email HTML, confirmed repeatedly while building the confirmation
// email. A single fixed heading level (rather than the blog's 2/3/4) and no
// font/color controls at all, matching "my aesthetics, hardcoded" — this is
// a content editor within a brand-locked template, not a design tool.
export const newsletterEditorExtensions = [
  StarterKit.configure({
    codeBlock: false,
    code: false,
    strike: false,
    underline: false,
    listItem: false,
    heading: { levels: [2] },
  }),
  PinkMarkerListItem,
  BaseTaskList.configure({ HTMLAttributes: { class: 'task-list' } }),
  NewsletterTaskItem.configure({ nested: true, HTMLAttributes: { class: 'task-list-item' } }),
  Image,
  CtaButton,
  YoutubeLink,
  Placeholder.configure({ placeholder: 'Write your newsletter...' }),
]
