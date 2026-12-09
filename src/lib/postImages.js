import { supabase } from './supabaseClient'

const WEBP_QUALITY = 0.82

// GIFs would lose their animation if re-encoded as a single WebP frame, and
// SVGs are already tiny vector markup — neither benefits from this.
const SKIP_TYPES = new Set(['image/gif', 'image/svg+xml'])

// Older Safari versions don't support WebP encoding via canvas.toBlob and
// silently fall back to image/png instead of honoring the requested type
// (per spec, not a bug) — checking blob.type catches that fallback so we
// don't mislabel a PNG as .webp, and also bail if "compression" somehow
// made the file bigger (e.g. an already-optimized source image).
async function compressToWebP(file) {
  if (SKIP_TYPES.has(file.type)) return file
  try {
    const bitmap = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    canvas.getContext('2d').drawImage(bitmap, 0, 0)
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', WEBP_QUALITY))
    if (!blob || blob.type !== 'image/webp' || blob.size >= file.size) return file
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.webp`, { type: blob.type })
  } catch {
    return file
  }
}

export async function uploadPostImage(slug, file) {
  const compressed = await compressToWebP(file)
  const ext = compressed.name.split('.').pop() || 'jpg'
  const path = `${slug}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  // Supabase Storage stamps every public object with X-Robots-Tag: none by
  // default, which Telegram/Signal's link-preview bots treat as "don't use
  // this image" (WhatsApp's bot ignores it) — override it at upload time.
  const { error } = await supabase.storage
    .from('post-images')
    .upload(path, compressed, { contentType: compressed.type, headers: { 'x-robots-tag': 'all' } })
  if (error) throw new Error(error.message)
  const { data } = supabase.storage.from('post-images').getPublicUrl(path)
  return data.publicUrl
}
