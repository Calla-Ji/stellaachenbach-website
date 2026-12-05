// Several email clients render a transparent PNG/WebP with a solid black
// fill instead of transparency (a long-documented Outlook/Windows Mail
// quirk, not unique to one client) — rather than chase which specific
// client misbehaves, this removes the transparency outright by compositing
// onto the given background color before upload, so there's no alpha
// channel left for any client to get wrong. Only used for newsletter image
// uploads — blog post images stay untouched, since those render in a real
// browser where transparency works fine.
export async function flattenImageBackground(file, backgroundColor) {
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') return file
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = backgroundColor
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) return file
  return new File([blob], file.name.replace(/\.[^.]+$/, '.png'), { type: 'image/png' })
}
