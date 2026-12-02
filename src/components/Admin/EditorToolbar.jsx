import checklistSvg from '@material-design-icons/svg/round/checklist.svg?raw'
import collectionsSvg from '@material-design-icons/svg/round/collections.svg?raw'
import boldSvg from '@material-design-icons/svg/round/format_bold.svg?raw'
import italicSvg from '@material-design-icons/svg/round/format_italic.svg?raw'
import bulletedSvg from '@material-design-icons/svg/round/format_list_bulleted.svg?raw'
import numberedSvg from '@material-design-icons/svg/round/format_list_numbered.svg?raw'
import quoteSvg from '@material-design-icons/svg/round/format_quote.svg?raw'
import strikethroughSvg from '@material-design-icons/svg/round/format_strikethrough.svg?raw'
import underlinedSvg from '@material-design-icons/svg/round/format_underlined.svg?raw'
import horizontalRuleSvg from '@material-design-icons/svg/round/horizontal_rule.svg?raw'
import imageSvg from '@material-design-icons/svg/round/image.svg?raw'
import linkSvg from '@material-design-icons/svg/round/link.svg?raw'
import looksTwoSvg from '@material-design-icons/svg/round/looks_two.svg?raw'
import looks3Svg from '@material-design-icons/svg/round/looks_3.svg?raw'
import looks4Svg from '@material-design-icons/svg/round/looks_4.svg?raw'
import tableSvg from '@material-design-icons/svg/round/table_chart.svg?raw'
import unfoldMoreSvg from '@material-design-icons/svg/round/unfold_more.svg?raw'

// Real SVGs (official Material Icons Round set) rather than the ligature
// webfont this replaced — a font's glyph can sit off-center within its own
// advance width in ways no amount of box-centering CSS can correct. An SVG's
// viewBox is an exact, uniformly-scaled coordinate system, so centering it
// in a fixed box is deterministic instead of a per-glyph guessing game.
const ICONS = {
  format_bold: boldSvg,
  format_italic: italicSvg,
  format_underlined: underlinedSvg,
  format_strikethrough: strikethroughSvg,
  looks_two: looksTwoSvg,
  looks_3: looks3Svg,
  looks_4: looks4Svg,
  format_list_bulleted: bulletedSvg,
  format_list_numbered: numberedSvg,
  checklist: checklistSvg,
  format_quote: quoteSvg,
  link: linkSvg,
  image: imageSvg,
  collections: collectionsSvg,
  table_chart: tableSvg,
  unfold_more: unfoldMoreSvg,
  horizontal_rule: horizontalRuleSvg,
}

// 34px, not 36px (w-9): the toolbar is 48px wide (border-box) with a 1px
// border + 6px padding per side, leaving exactly 48 - 2*1 - 2*6 = 34px of
// content width. w-9 (36px) was 2px too wide for that — measured directly
// (see PR discussion), the button overflowed its own container by 2px,
// which the browser resolved asymmetrically rather than erroring, hence the
// consistent rightward bias. mx-auto is kept as a second safety net now
// that the sizes actually fit.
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

// A single-file vertical strip of icon buttons — sleeker than the old
// text-label grid, and narrow enough to sit beside the content column
// without crowding it.
export function EditorToolbar({ editor, onInsertImage, onInsertGallery, onInsertTable, onInsertDetails }) {
  if (!editor) return null

  return (
    <div
      // AdminLayout's <main> is the actual scroll container (the header
      // sits outside it, never scrolling) — so `top` here is relative to
      // main's own scrollport, which already starts right below the header.
      // No header-height measurement needed.
      className="sticky top-4 z-20 flex w-12 shrink-0 flex-col items-center gap-1.5 self-start rounded-[8px] border border-neutron bg-supernova p-1.5"
    >
      <ToolbarButton title="Bold" icon="format_bold" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} />
      <ToolbarButton title="Italic" icon="format_italic" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} />
      <ToolbarButton
        title="Underline"
        icon="format_underlined"
        active={editor.isActive('underline')}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      />
      <ToolbarButton
        title="Strikethrough"
        icon="format_strikethrough"
        active={editor.isActive('strike')}
        onClick={() => editor.chain().focus().toggleStrike().run()}
      />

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
      <ToolbarButton title="Gallery (multiple images in one row)" icon="collections" onClick={onInsertGallery} />
      <ToolbarButton title="Table" icon="table_chart" onClick={onInsertTable} />
      <ToolbarButton title="Collapsible section" icon="unfold_more" onClick={onInsertDetails} />
      <ToolbarButton title="Horizontal rule" icon="horizontal_rule" onClick={() => editor.chain().focus().setHorizontalRule().run()} />
    </div>
  )
}
