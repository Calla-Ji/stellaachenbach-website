// A true static preview of what was actually sent — not a locked editor.
// Editing a sent issue makes no sense (nothing re-sends), and reusing the
// TipTap editor for it was also the source of a real bug: loading content
// into the editor fires an 'update' event, which the autosave effect
// picked up and used to immediately re-save — silently overwriting the
// sent record with whatever the editor's schema happened to coerce it to.
// This bypasses the editor entirely for a sent issue, so there's nothing
// left that could re-save over it.
export function NewsletterPreview({ subject, heroImageUrl, bodyHtml }) {
  return (
    <div className="mx-auto max-w-2xl">
      {/* Natural width/height, not a fixed-height object-cover crop — hero
          uploads are authored at a fixed 2160x1080 (2:1), so the image's own
          aspect ratio already reproduces that exactly at any width. Matches
          the sent email's own hero treatment (see send-newsletter). */}
      {heroImageUrl && <img src={heroImageUrl} alt="" className="mb-8 block w-full rounded-[8px]" />}
      <div className="rounded-[8px] bg-supernova p-8 shadow-[0_8px_20px_-6px_rgba(19,23,24,0.18)]">
        <p className="font-display mb-2 text-xs uppercase tracking-[0.2em] text-pink-dwarf">// Newsletter</p>
        <h1 className="font-display mb-6 text-2xl uppercase tracking-tight text-neutron">{subject || 'Untitled newsletter'}</h1>
        <div className="mb-6 border-t border-neutron/15" />
        <div className="prose-newsletter" dangerouslySetInnerHTML={{ __html: bodyHtml || '' }} />
      </div>
    </div>
  )
}
