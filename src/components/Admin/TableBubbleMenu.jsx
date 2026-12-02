import { BubbleMenu } from '@tiptap/react/menus'

const BUTTON_CLASS =
  'font-display rounded-[4px] border border-neutron/20 px-2 py-1 text-[10px] uppercase tracking-[0.08em] text-wormhole transition-colors hover:border-neutron/40'

// Table editing is rare enough not to deserve permanent space in the main
// icon toolbar — this only appears while the cursor is actually inside a
// table, next to it, via TipTap's floating bubble menu.
export function TableBubbleMenu({ editor }) {
  if (!editor) return null

  return (
    <BubbleMenu
      editor={editor}
      shouldShow={({ editor }) => editor.isActive('table')}
      className="flex gap-1 rounded-[6px] border border-neutron/10 bg-supernova p-1 shadow-[0_8px_20px_-6px_rgba(19,23,24,0.25)]"
    >
      <button type="button" title="Add row below" className={BUTTON_CLASS} onClick={() => editor.chain().focus().addRowAfter().run()}>
        + Row
      </button>
      <button type="button" title="Delete current row" className={BUTTON_CLASS} onClick={() => editor.chain().focus().deleteRow().run()}>
        − Row
      </button>
      <button type="button" title="Add column to the right" className={BUTTON_CLASS} onClick={() => editor.chain().focus().addColumnAfter().run()}>
        + Col
      </button>
      <button type="button" title="Delete current column" className={BUTTON_CLASS} onClick={() => editor.chain().focus().deleteColumn().run()}>
        − Col
      </button>
      <button
        type="button"
        title="Delete the whole table"
        className={`${BUTTON_CLASS} border-pink-dwarf/30 text-pink-dwarf hover:border-pink-dwarf/60`}
        onClick={() => editor.chain().focus().deleteTable().run()}
      >
        Delete table
      </button>
    </BubbleMenu>
  )
}
