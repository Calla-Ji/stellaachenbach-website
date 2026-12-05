import checklistSvg from '@material-design-icons/svg/round/checklist.svg?raw'
import collectionsSvg from '@material-design-icons/svg/round/collections.svg?raw'
import boldSvg from '@material-design-icons/svg/round/format_bold.svg?raw'
import italicSvg from '@material-design-icons/svg/round/format_italic.svg?raw'
import bulletedSvg from '@material-design-icons/svg/round/format_list_bulleted.svg?raw'
import numberedSvg from '@material-design-icons/svg/round/format_list_numbered.svg?raw'
import quoteSvg from '@material-design-icons/svg/round/format_quote.svg?raw'
import horizontalRuleSvg from '@material-design-icons/svg/round/horizontal_rule.svg?raw'
import imageSvg from '@material-design-icons/svg/round/image.svg?raw'
import linkSvg from '@material-design-icons/svg/round/link.svg?raw'
import looksTwoSvg from '@material-design-icons/svg/round/looks_two.svg?raw'
import looks3Svg from '@material-design-icons/svg/round/looks_3.svg?raw'
import looks4Svg from '@material-design-icons/svg/round/looks_4.svg?raw'
import smartButtonSvg from '@material-design-icons/svg/round/smart_button.svg?raw'
import youtubeSvg from '@material-design-icons/svg/round/smart_display.svg?raw'
import tableSvg from '@material-design-icons/svg/round/table_chart.svg?raw'
import unfoldMoreSvg from '@material-design-icons/svg/round/unfold_more.svg?raw'
import { extractYoutubeId } from '../../lib/tiptap/newsletterExtensions'

const ICONS = {
  checklist: checklistSvg,
  collections: collectionsSvg,
  format_bold: boldSvg,
  format_italic: italicSvg,
  format_list_bulleted: bulletedSvg,
  format_list_numbered: numberedSvg,
  format_quote: quoteSvg,
  link: linkSvg,
  image: imageSvg,
  looks_two: looksTwoSvg,
  looks_3: looks3Svg,
  looks_4: looks4Svg,
  horizontal_rule: horizontalRuleSvg,
  smart_button: smartButtonSvg,
  smart_display: youtubeSvg,
  table_chart: tableSvg,
  unfold_more: unfoldMoreSvg,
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

export function NewsletterToolbar({ editor, onInsertImage, onInsertGallery }) {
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

  function insertTable() {
    editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
  }

  function insertCallout() {
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'details',
        content: [
          { type: 'detailsSummary', content: [{ type: 'text', text: 'Summary' }] },
          { type: 'detailsContent', content: [{ type: 'paragraph' }] },
        ],
      })
      .run()
  }

  return (
    <div className="sticky top-4 z-20 flex w-12 shrink-0 flex-col items-center gap-1.5 self-start rounded-[8px] border border-neutron bg-supernova p-1.5">
      <ToolbarButton title="Bold" icon="format_bold" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} />
      <ToolbarButton title="Italic" icon="format_italic" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} />

      <div className="h-px w-full bg-neutron" />

      {/* Circled-number icons stand in for heading levels — tooltip spells out "Heading N". */}
      {[
        [2, 'looks_two'],
        [3, 'looks_3'],
        [4, 'looks_4'],
      ].map(([level, icon]) => (
        <ToolbarButton
          key={level}
          title={`Heading ${level}`}
          icon={icon}
          active={editor.isActive('heading', { level })}
          onClick={() => editor.chain().focus().toggleHeading({ level }).run()}
        />
      ))}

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
      <ToolbarButton title="Gallery (multiple images side by side)" icon="collections" onClick={onInsertGallery} />
      <ToolbarButton title="Table" icon="table_chart" onClick={insertTable} />
      <ToolbarButton
        title="Callout box (always fully visible once emailed — email can't run the JavaScript a real collapsible needs)"
        icon="unfold_more"
        onClick={insertCallout}
      />
      <ToolbarButton title="Button with a link" icon="smart_button" onClick={insertButton} />
      <ToolbarButton title="YouTube video (thumbnail + link — can't play in email)" icon="smart_display" onClick={insertYoutube} />
    </div>
  )
}
