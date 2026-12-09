// Moves the local content/posts/ backup (see scripts/backup-paragraph.mjs)
// into Supabase: uploads every image to the post-images bucket, rewrites
// every reference to it in the post body, then upserts the post row.
// Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { loadEnv } from './lib/env.mjs'

const ROOT = process.cwd()
const POSTS_DIR = path.join(ROOT, 'content', 'posts')
const BUCKET = 'post-images'

function replaceUrlsInDoc(node, urlMap) {
  if (!node || typeof node !== 'object') return
  if (node.type === 'image' && node.attrs?.src && urlMap.has(node.attrs.src)) {
    node.attrs.src = urlMap.get(node.attrs.src)
  }
  if (node.type === 'embedly' && node.attrs?.data) {
    try {
      const data = JSON.parse(node.attrs.data)
      if (data.thumbnail_url && urlMap.has(data.thumbnail_url)) {
        data.thumbnail_url = urlMap.get(data.thumbnail_url)
      }
      if (data.img?.src && urlMap.has(data.img.src)) {
        data.img.src = urlMap.get(data.img.src)
      }
      node.attrs.data = JSON.stringify(data)
    } catch {
      // malformed embed payload — leave as-is
    }
  }
  if (Array.isArray(node.content)) node.content.forEach((child) => replaceUrlsInDoc(child, urlMap))
}

function replaceUrlsInHtml(html, urlMap) {
  let result = html
  for (const [original, replacement] of urlMap) {
    result = result.split(original).join(replacement)
  }
  return result
}

async function uploadPostImages(supabase, slug, images) {
  const urlMap = new Map()
  for (const { url, file } of images) {
    const bytes = await readFile(path.join(POSTS_DIR, slug, 'images', file))
    const storagePath = `${slug}/${file}`
    // Supabase Storage stamps every public object with X-Robots-Tag: none by
    // default, which Telegram/Signal's link-preview bots treat as "don't use
    // this image" (WhatsApp's bot ignores it) — override it at upload time.
    const { error } = await supabase.storage.from(BUCKET).upload(storagePath, bytes, {
      upsert: true,
      contentType: file.endsWith('.png') ? 'image/png' : 'image/jpeg',
      headers: { 'x-robots-tag': 'all' },
    })
    if (error) throw new Error(`Upload failed for ${storagePath}: ${error.message}`)
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(storagePath)
    urlMap.set(url, data.publicUrl)
  }
  return urlMap
}

async function importPost(supabase, slug) {
  const dir = path.join(POSTS_DIR, slug)
  const meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8'))
  const doc = JSON.parse(await readFile(path.join(dir, 'content.tiptap.json'), 'utf8'))
  const html = await readFile(path.join(dir, 'content.html'), 'utf8')

  const urlMap = await uploadPostImages(supabase, slug, meta.images)
  replaceUrlsInDoc(doc, urlMap)
  const bodyHtml = replaceUrlsInHtml(html, urlMap)
  const heroImageUrl = meta.imageUrl ? urlMap.get(meta.imageUrl) ?? meta.imageUrl : null

  const { error } = await supabase
    .from('posts')
    .upsert(
      {
        paragraph_id: meta.id,
        slug: meta.slug,
        title: meta.title,
        subtitle: meta.subtitle,
        categories: meta.categories,
        hero_image_url: heroImageUrl,
        body_json: doc,
        body_html: bodyHtml,
        status: 'published',
        published_at: new Date(Number(meta.publishedAt)).toISOString(),
        updated_at: new Date(Number(meta.updatedAt)).toISOString(),
      },
      { onConflict: 'slug' },
    )
  if (error) throw new Error(`Insert failed for ${slug}: ${error.message}`)
  return { imageCount: urlMap.size }
}

async function verify(supabase) {
  const { count, error: countError } = await supabase
    .from('posts')
    .select('*', { count: 'exact', head: true })
  if (countError) throw countError

  const { data: posts, error: fetchError } = await supabase
    .from('posts')
    .select('slug, hero_image_url, body_html')
  if (fetchError) throw fetchError

  const leftovers = posts.filter(
    (p) =>
      p.body_html.includes('storage.googleapis.com/papyrus_images') ||
      p.hero_image_url?.includes('storage.googleapis.com/papyrus_images'),
  )

  console.log(`\nVerification: ${count} rows in posts.`)
  if (leftovers.length) {
    console.log(`${leftovers.length} post(s) still reference the old Paragraph image host:`)
    leftovers.forEach((p) => console.log(`  ${p.slug}`))
  } else {
    console.log('No remaining storage.googleapis.com/papyrus_images URLs.')
  }
}

async function main() {
  const env = await loadEnv()
  const supabaseUrl = env.VITE_SUPABASE_URL
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local')
  }
  const supabase = createClient(supabaseUrl, serviceRoleKey)

  const slugs = (await readdir(POSTS_DIR, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)

  console.log(`Importing ${slugs.length} posts...`)
  for (const [i, slug] of slugs.entries()) {
    process.stdout.write(`[${i + 1}/${slugs.length}] ${slug} ... `)
    const { imageCount } = await importPost(supabase, slug)
    console.log(`${imageCount} images uploaded`)
  }

  await verify(supabase)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
