const BUTTON_CLASS =
  'flex h-9 w-9 items-center justify-center rounded-[4px] border transition-colors'

function Icon({ name }) {
  // Ligature-based — the glyph renders from this literal icon name, per
  // Google's Material Icons Round font (see src/index.css for the @font-face
  // and the .material-icons-round rendering rules it doesn't ship itself).
  return (
    <span className="material-icons-round text-[20px] leading-none" aria-hidden="true">
      {name}
    </span>
  )
}

function ToolbarButton({ active, onClick, title, icon }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`${BUTTON_CLASS} ${active ? 'border-neutron bg-neutron text-supernova' : 'border-neutron/20 text-wormhole hover:border-neutron/40'}`}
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
      className="sticky z-20 flex w-12 shrink-0 flex-col gap-1.5 self-start rounded-[8px] border border-neutron/10 bg-supernova p-1.5"
      style={{ top: `calc(var(--admin-header-h) + 0.75rem)` }}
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

      <div className="h-px w-full bg-neutron/10" />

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

      <div className="h-px w-full bg-neutron/10" />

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

      <div className="h-px w-full bg-neutron/10" />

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
