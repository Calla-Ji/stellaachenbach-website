// Pure query logic, shared between the browser (src/lib/blogApi.js, using a
// client built from import.meta.env) and the Node prerender script
// (scripts/lib/blogApiNode.mjs, using a client built from process.env) —
// the Supabase client is passed in rather than imported here so this module
// has no environment-specific code in it.
const LIST_COLUMNS = 'id, title, subtitle, slug, categories, hero_image_url, excerpt, published_at, updated_at'
const POST_COLUMNS = `${LIST_COLUMNS}, body_html, seo_title, seo_description, seo_image_url`

function toEpochMs(isoString) {
  return isoString ? new Date(isoString).getTime() : null
}

function mapRow(row, { includeBody = false } = {}) {
  const mapped = {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    slug: row.slug,
    categories: row.categories,
    imageUrl: row.hero_image_url,
    excerpt: row.excerpt,
    publishedAt: toEpochMs(row.published_at),
    updatedAt: toEpochMs(row.updated_at),
  }
  if (includeBody) {
    mapped.staticHtml = row.body_html
    mapped.seoTitle = row.seo_title
    mapped.seoDescription = row.seo_description
    mapped.seoImageUrl = row.seo_image_url
  }
  return mapped
}

export async function listBlogPosts(client) {
  const { data, error } = await client
    .from('posts')
    .select(LIST_COLUMNS)
    .eq('status', 'published')
    .order('published_at', { ascending: false })
  if (error) throw new Error(error.message)
  return data.map((row) => mapRow(row))
}

export async function getBlogPost(client, slug) {
  const { data, error } = await client
    .from('posts')
    .select(POST_COLUMNS)
    .eq('status', 'published')
    .eq('slug', slug)
    .single()
  if (error) throw new Error(error.message)
  return mapRow(data, { includeBody: true })
}
