// Full-bleed, gradient-overlaid treatment for a post's hero image — shared by
// the blog index's pinned/most-recent post and an individual post page's own
// hero, so both read as the same "big image" moment rather than two
// different designs for the same idea.
export function BlogHero({ imageUrl, category, title, subtitle, children }) {
  return (
    <div className="relative block w-full overflow-hidden">
      {/* Natural width/height, not a fixed-height object-cover box — the
          box's own height used to be tied to viewport height (and later a
          flat min-height) while its width tracked the container, so on a
          narrower/shorter render the box got forced taller than the image
          itself, leaving a band of bare gradient below it with nothing
          underneath. Letting the image set the box's height outright means
          it's always shown in full, proportionally, at any width, with the
          overlay exactly matching it. */}
      {imageUrl && <img src={imageUrl} alt={title} className="block w-full" />}
      <div
        className="absolute inset-0"
        style={{ background: 'linear-gradient(90deg, rgba(19,23,24,0.92) 0%, rgba(19,23,24,0.65) 32%, rgba(19,23,24,0.05) 65%, rgba(19,23,24,0) 100%)' }}
      />
      <div className="absolute inset-0 flex flex-col justify-center px-6 sm:px-14">
        <div className="max-w-md">
          {category && (
            <p className="font-display mb-2 text-xs uppercase tracking-[0.2em] sm:mb-3 sm:text-sm" style={{ color: 'var(--color-pink-dwarf)' }}>
              {`// ${category}`}
            </p>
          )}
          {/* Smaller + clamped on mobile — at a narrow width the title and the
              full excerpt text were eating almost the whole hero, so the
              overlay read as a wall of text instead of a photo with a
              caption on it. */}
          <h1 className="font-display mb-2 text-2xl uppercase tracking-tight text-white sm:mb-4 sm:text-3xl lg:text-4xl">{title}</h1>
          {subtitle && (
            <p className={`line-clamp-2 text-sm leading-relaxed text-white/80 sm:line-clamp-3 ${children ? 'mb-4 sm:mb-5' : ''}`}>
              {subtitle}
            </p>
          )}
          {children}
        </div>
      </div>
    </div>
  )
}
