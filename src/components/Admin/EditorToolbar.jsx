const BUTTON_CLASS =
  'font-display rounded-[4px] border px-2.5 py-1 text-[11px] uppercase tracking-[0.08em] transition-colors'

function ToolbarButton({ active, onClick, children, title }) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`${BUTTON_CLASS} ${active ? 'border-neutron bg-neutron text-supernova' : 'border-neutron/20 text-wormhole hover:border-neutron/40'}`}
    >
      {children}
    </button>
  )
}

// Text-label buttons rather than an icon set — keeps this dependency-free
// and matches the site's plain, HUD-label typography instead of importing
// a whole icon library for a handful of glyphs.
export function EditorToolbar({ editor, onInsertImage, onInsertTable, onInsertDetails }) {
  if (!editor) return null

  return (
    <div className="mb-3 flex flex-wrap gap-1.5 rounded-[8px] border border-neutron/10 bg-neutron/[0.02] p-2">
      <ToolbarButton title="Bold" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}>
        B
      </ToolbarButton>
      <ToolbarButton title="Italic" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}>
        I
      </ToolbarButton>
      <ToolbarButton title="Underline" active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}>
        U
      </ToolbarButton>
      <ToolbarButton title="Strikethrough" active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()}>
        S
      </ToolbarButton>

      <div className="mx-1 w-px self-stretch bg-neutron/10" />

      {[2, 3, 4].map((level) => (
        <ToolbarButton
          key={level}
          title={`Heading ${level}`}
          active={editor.isActive('heading', { level })}
          onClick={() => editor.chain().focus().toggleHeading({ level }).run()}
        >
          H{level}
        </ToolbarButton>
      ))}

      <div className="mx-1 w-px self-stretch bg-neutron/10" />

      <ToolbarButton title="Bullet list" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>
        List
      </ToolbarButton>
      <ToolbarButton title="Numbered list" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
        1. List
      </ToolbarButton>
      <ToolbarButton title="Task list" active={editor.isActive('taskList')} onClick={() => editor.chain().focus().toggleTaskList().run()}>
        Tasks
      </ToolbarButton>
      <ToolbarButton title="Quote" active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
        Quote
      </ToolbarButton>

      <div className="mx-1 w-px self-stretch bg-neutron/10" />

      <ToolbarButton
        title="Link"
        active={editor.isActive('link')}
        onClick={() => {
          const href = window.prompt('Link URL', editor.getAttributes('link').href ?? 'https://')
          if (href === null) return
          if (href === '') editor.chain().focus().unsetLink().run()
          else editor.chain().focus().setLink({ href, target: '_blank', rel: 'noopener noreferrer nofollow ugc' }).run()
        }}
      >
        Link
      </ToolbarButton>
      <ToolbarButton title="Image" onClick={onInsertImage}>
        Image
      </ToolbarButton>
      <ToolbarButton title="Table" onClick={onInsertTable}>
        Table
      </ToolbarButton>
      <ToolbarButton title="Collapsible section" onClick={onInsertDetails}>
        Details
      </ToolbarButton>
      <ToolbarButton title="Horizontal rule" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
        ―
      </ToolbarButton>
    </div>
  )
}
