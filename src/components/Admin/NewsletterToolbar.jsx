import checklistSvg from '@material-design-icons/svg/round/checklist.svg?raw'
import boldSvg from '@material-design-icons/svg/round/format_bold.svg?raw'
import italicSvg from '@material-design-icons/svg/round/format_italic.svg?raw'
import bulletedSvg from '@material-design-icons/svg/round/format_list_bulleted.svg?raw'
import numberedSvg from '@material-design-icons/svg/round/format_list_numbered.svg?raw'
import quoteSvg from '@material-design-icons/svg/round/format_quote.svg?raw'
import horizontalRuleSvg from '@material-design-icons/svg/round/horizontal_rule.svg?raw'
import imageSvg from '@material-design-icons/svg/round/image.svg?raw'
import linkSvg from '@material-design-icons/svg/round/link.svg?raw'
import looksTwoSvg from '@material-design-icons/svg/round/looks_two.svg?raw'
import smartButtonSvg from '@material-design-icons/svg/round/smart_button.svg?raw'
import youtubeSvg from '@material-design-icons/svg/round/smart_display.svg?raw'
import { extractYoutubeId } from '../../lib/tiptap/newsletterExtensions'

const ICONS = {
  checklist: checklistSvg,
  format_bold: boldSvg,
  format_italic: italicSvg,
  format_list_bulleted: bulletedSvg,
  format_list_numbered: numberedSvg,
  format_quote: quoteSvg,
  link: linkSvg,
  image: imageSvg,
  looks_two: looksTwoSvg,
  horizontal_rule: horizontalRuleSvg,
  smart_button: smartButtonSvg,
  smart_display: youtubeSvg,
}

const BUTTON_CLASS =
  'mx-auto flex h-[34px] w-[34px] items-center justify-center rounded-[4px] border border-neutron transition-colors'

function Icon({ name }) {
  return (
    <span
      className="block h-5 w-5 [&>svg]:block [&>svg]:h-full [&>svg]:w-full [&>svg]:fill-current"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
    />
  )
}

function ToolbarButton({ active, onClick, title, icon }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`${BUTTON_CLASS} ${active ? 'bg-neutron text-supernova' : 'text-neutron hover:bg-neutron/10'}`}
    >
      <Icon name={icon} />
    </button>
  )
}

// Only buttons for exactly what newsletterEditorExtensions supports — no
// underline/strikethrough/table/gallery/details buttons like the blog post
// toolbar has, since none of those extensions are loaded here.
export function NewsletterToolbar({ editor, onInsertImage }) {
  if (!editor) return null

  function insertButton() {
    const label = window.prompt('Button text', 'Read Now')
    if (label === null) return
    const href = window.prompt('Button link URL', 'https://')
    if (href === null) return
    editor.chain().focus().insertContent({ type: 'ctaButton', attrs: { label, href } }).run()
  }

  function insertYoutube() {
    const input = window.prompt('YouTube video URL or ID')
    if (!input) return
    const videoId = extractYoutubeId(input)
    if (!videoId) {
      window.alert("Couldn't find a video ID in that — paste the full YouTube URL or just the 11-character video ID.")
      return
    }
    editor.chain().focus().insertContent({ type: 'youtubeLink', attrs: { videoId } }).run()
  }

  return (
    <div className="sticky top-4 z-20 flex w-12 shrink-0 flex-col items-center gap-1.5 self-start rounded-[8px] border border-neutron bg-supernova p-1.5">
      <ToolbarButton title="Bold" icon="format_bold" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} />
      <ToolbarButton title="Italic" icon="format_italic" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} />

      <div className="h-px w-full bg-neutron" />

      <ToolbarButton
        title="Heading"
        icon="looks_two"
        active={editor.isActive('heading', { level: 2 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      />

      <div className="h-px w-full bg-neutron" />

      <ToolbarButton
        title="Bullet list"
        icon="format_list_bulleted"
        active={editor.isActive('bulletList')}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      />
      <ToolbarButton
        title="Numbered list"
        icon="format_list_numbered"
        active={editor.isActive('orderedList')}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      />
      <ToolbarButton
        title="Task list"
        icon="checklist"
        active={editor.isActive('taskList')}
        onClick={() => editor.chain().focus().toggleTaskList().run()}
      />
      <ToolbarButton
        title="Quote"
        icon="format_quote"
        active={editor.isActive('blockquote')}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      />
      <ToolbarButton title="Separation line" icon="horizontal_rule" onClick={() => editor.chain().focus().setHorizontalRule().run()} />

      <div className="h-px w-full bg-neutron" />

      <ToolbarButton
        title="Link"
        icon="link"
        active={editor.isActive('link')}
        onClick={() => {
          const href = window.prompt('Link URL', editor.getAttributes('link').href ?? 'https://')
          if (href === null) return
          if (href === '') editor.chain().focus().unsetLink().run()
          else editor.chain().focus().setLink({ href, target: '_blank', rel: 'noopener noreferrer nofollow ugc' }).run()
        }}
      />
      <ToolbarButton title="Image" icon="image" onClick={onInsertImage} />
      <ToolbarButton title="Button with a link" icon="smart_button" onClick={insertButton} />
      <ToolbarButton title="YouTube video (thumbnail + link — can't play in email)" icon="smart_display" onClick={insertYoutube} />
    </div>
  )
}
