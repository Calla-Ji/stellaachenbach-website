// Runs after `vite build` (see package.json). Fetches every published post
// from Supabase and writes a real dist/blog/<slug>/index.html per post — its
// own title/description/canonical/OG/Twitter tags and Article JSON-LD, plus a
// brand-styled static snapshot of the post's header + hero image + body in
// the page itself. That static snapshot is what crawlers that never run
// JS (Slack, Twitter/X, iMessage, Discord, LinkedIn previews) actually see —
// the client bundle still boots normally on top of it for real visitors
// (main.jsx uses createRoot, not hydrateRoot, so it fully replaces this
// markup rather than needing it to match exactly).
//
// A transient Supabase failure here shouldn't block deploying the rest of
// the site, so failures are logged and swallowed (exit 0) rather than
// failing the whole build — the next scheduled rebuild just tries again.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { formatDate } from '../src/lib/formatDate.js'
import { getBlogPost, listBlogPosts } from './lib/blogApiNode.mjs'
import { splitCategoryFromTitle } from '../src/lib/postTitle.js'
import { SITE_URL } from '../src/lib/useDocumentMeta.js'

const BLOG_INDEX_TITLE = 'Blog — Stella Achenbach'
const BLOG_INDEX_DESCRIPTION = 'Writing on design, technology, and the projects in between.'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DIST_DIR = path.join(__dirname, '..', 'dist')
const TEMPLATE_PATH = path.join(DIST_DIR, 'index.html')
const SEO_BLOCK_RE = /<!-- SEO:START -->[\s\S]*?<!-- SEO:END -->/
const PRERENDER_MARKER = '<!-- PRERENDER:START --><!-- PRERENDER:END -->'
const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.png`

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function buildHead({ url, title, description, image, isDefaultImage, publishedAt }) {
  const safeTitle = escapeHtml(`${title} — Stella Achenbach`)
  const safeDescription = escapeHtml(description)
  const safeImage = escapeHtml(image)
  // Only the fallback og-image.png's dimensions are actually known — a
  // post's own Paragraph image could be any aspect ratio, and declaring the
  // wrong size risks a cropped/stretched preview in clients that trust it.
  const imageDimensions = isDefaultImage
    ? `\n    <meta property="og:image:width" content="1200" />\n    <meta property="og:image:height" content="630" />`
    : ''

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: title,
    description,
    image: [image],
    datePublished: publishedAt ? new Date(Number(publishedAt)).toISOString() : undefined,
    author: { '@type': 'Person', name: 'Stella Achenbach', url: SITE_URL },
    publisher: { '@type': 'Person', name: 'Stella Achenbach', url: SITE_URL },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
  }

  // Lets Google show "stellaachenbach.com › Blog › <title>" as the search
  // result's breadcrumb trail instead of the raw URL — a click-through-rate
  // nicety only, no effect on indexing or ranking. No per-category route
  // exists on this site (just /blog and /blog/:slug), so the trail is
  // always this same three-level shape.
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog` },
      { '@type': 'ListItem', position: 3, name: title, item: url },
    ],
  }

  return `<!-- SEO:START -->
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDescription}" />
    <link rel="canonical" href="${url}" />

    <meta property="og:site_name" content="Stella Achenbach" />
    <meta property="og:type" content="article" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDescription}" />
    <meta property="og:image" content="${safeImage}" />${imageDimensions}

    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDescription}" />
    <meta name="twitter:image" content="${safeImage}" />

    <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
    <script type="application/ld+json">${JSON.stringify(breadcrumbJsonLd)}</script>
    <!-- SEO:END -->`
}

// Mirrors PageHeader + BlogPost's own hero/body treatment (same Tailwind
// classes, already compiled into the build's CSS) so the static snapshot
// looks like a real page from this brand, not a bare content dump. A post
// with a hero image gets BlogPost.jsx's full-bleed BlogHero treatment
// (title/topic overlaid on the image); one without falls back to the plain
// PageHeader block.
function buildBodySnapshot({ category, title, subtitle, image, staticHtml }) {
  const body = `<div class="prose-blog text-sm leading-relaxed text-wormhole">${staticHtml || ''}</div>`

  if (image) {
    return `<!-- PRERENDER:START -->
    <section>
      <div class="relative block w-full overflow-hidden">
        <img src="${escapeHtml(image)}" alt="${escapeHtml(title)}" class="block w-full" />
        <div class="absolute inset-0" style="background: linear-gradient(90deg, rgba(19,23,24,0.92) 0%, rgba(19,23,24,0.65) 32%, rgba(19,23,24,0.05) 65%, rgba(19,23,24,0) 100%);"></div>
        <div class="absolute inset-0 flex flex-col justify-center px-6 sm:px-14">
          <div class="max-w-md">
            <p class="font-display mb-2 text-xs uppercase tracking-[0.2em] sm:mb-3 sm:text-sm" style="color: var(--color-pink-dwarf);">// ${escapeHtml(category ?? 'Blog')}</p>
            <h1 class="font-display mb-2 text-2xl uppercase tracking-tight text-white sm:mb-4 sm:text-3xl lg:text-4xl">${escapeHtml(title)}</h1>
            ${subtitle ? `<p class="line-clamp-2 text-sm leading-relaxed text-white/80 sm:line-clamp-3">${escapeHtml(subtitle)}</p>` : ''}
          </div>
        </div>
      </div>
      <div class="mx-auto max-w-3xl px-6 pb-20 pt-10">${body}</div>
    </section>
    <!-- PRERENDER:END -->`
  }

  return `<!-- PRERENDER:START -->
    <section class="mx-auto max-w-3xl px-6 py-20">
      <div class="mb-10">
        <p class="font-display mb-2 text-base uppercase tracking-[0.2em] text-pink-dwarf">// ${escapeHtml(category ?? 'Blog')}</p>
        <h1 class="font-display mb-4 text-3xl uppercase tracking-tight text-neutron">${escapeHtml(title)}</h1>
        ${subtitle ? `<p class="max-w-2xl text-sm leading-relaxed text-wormhole">${escapeHtml(subtitle)}</p>` : ''}
      </div>
      ${body}
    </section>
    <!-- PRERENDER:END -->`
}

// The blog index was the one top-level route with no static snapshot at
// all — unlike individual posts, it only ever got its real title/content
// after client JS ran, so non-JS crawlers and social-preview bots saw the
// generic homepage SEO tags for /blog, and Google's own two-pass indexing
// (raw HTML first, JS-rendered content later) meant it lagged behind every
// other page in actually getting indexed.
function buildBlogIndexHead(entries) {
  const url = `${SITE_URL}/blog`
  const safeTitle = escapeHtml(BLOG_INDEX_TITLE)
  const safeDescription = escapeHtml(BLOG_INDEX_DESCRIPTION)

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: BLOG_INDEX_TITLE,
    description: BLOG_INDEX_DESCRIPTION,
    url,
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: entries.map((entry, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: entry.url,
        name: entry.title,
      })),
    },
  }

  return `<!-- SEO:START -->
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDescription}" />
    <link rel="canonical" href="${url}" />

    <meta property="og:site_name" content="Stella Achenbach" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDescription}" />
    <meta property="og:image" content="${DEFAULT_OG_IMAGE}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />

    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDescription}" />
    <meta name="twitter:image" content="${DEFAULT_OG_IMAGE}" />

    <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
    <!-- SEO:END -->`
}

// Real `<a>` links to every post, not just a sitemap entry — gives crawlers
// an actual on-page path to each post from the index, the same way a real
// visitor would find them, rather than relying on the sitemap alone.
function buildBlogIndexBody(entries) {
  const cards = entries
    .map(
      ({ url, category, title, publishedAt, image, description }) => `
      <a href="${url}" class="flex h-full flex-col overflow-hidden rounded-[4px] border border-neutron/10 shadow-[0_8px_20px_-6px_rgba(19,23,24,0.18)]">
        ${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(title)}" class="block w-full" />` : ''}
        <div class="flex flex-1 flex-col p-5">
          <p class="font-display mb-1.5 flex items-center gap-2 text-[11px] uppercase tracking-[0.15em] text-wormhole">
            ${category ? `<span class="text-pink-dwarf">// ${escapeHtml(category)}</span>` : ''}
            <span>${publishedAt ? formatDate(publishedAt) : ''}</span>
          </p>
          <h2 class="font-display mb-2 text-base uppercase tracking-tight text-neutron">${escapeHtml(title)}</h2>
          ${description ? `<p class="text-sm leading-relaxed text-wormhole">${escapeHtml(description)}</p>` : ''}
        </div>
      </a>`,
    )
    .join('\n')

  return `<!-- PRERENDER:START -->
    <section class="mx-auto max-w-6xl px-6 py-20 sm:px-14">
      <div class="mb-10">
        <p class="font-display mb-2 text-base uppercase tracking-[0.2em] text-pink-dwarf">// Blog</p>
        <h1 class="font-display mb-4 text-3xl uppercase tracking-tight text-neutron">Blog</h1>
        <p class="max-w-2xl text-sm leading-relaxed text-wormhole">${escapeHtml(BLOG_INDEX_DESCRIPTION)}</p>
      </div>
      <div class="grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">${cards}</div>
    </section>
    <!-- PRERENDER:END -->`
}

async function updateSitemap(postEntries) {
  const sitemapPath = path.join(DIST_DIR, 'sitemap.xml')
  const existing = await readFile(sitemapPath, 'utf8')
  const postXml = postEntries
    .map(({ url, publishedAt }) => {
      const lastmod = publishedAt ? `<lastmod>${new Date(Number(publishedAt)).toISOString().slice(0, 10)}</lastmod>` : ''
      return `  <url><loc>${url}</loc>${lastmod}</url>`
    })
    .join('\n')
  // Drops the "posts aren't listed here" disclaimer comment from the static
  // template — no longer true for this generated copy.
  const updated = existing.replace(/\s*<!--[\s\S]*?-->\s*<\/urlset>/, `\n${postXml}\n</urlset>`)
  await writeFile(sitemapPath, updated)
}

function buildRssFeed(entries) {
  const items = entries
    .map(
      ({ url, title, description, publishedAt }) => `
    <item>
      <title>${escapeHtml(title)}</title>
      <link>${url}</link>
      <guid>${url}</guid>
      <pubDate>${new Date(Number(publishedAt)).toUTCString()}</pubDate>
      <description>${escapeHtml(description)}</description>
    </item>`,
    )
    .join('')

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeHtml(BLOG_INDEX_TITLE)}</title>
    <link>${SITE_URL}/blog</link>
    <description>${escapeHtml(BLOG_INDEX_DESCRIPTION)}</description>${items}
  </channel>
</rss>`
}

async function main() {
  let posts
  try {
    posts = await listBlogPosts()
  } catch (err) {
    console.error('Blog prerender: could not reach Supabase, skipping.', err)
    return
  }

  const template = await readFile(TEMPLATE_PATH, 'utf8')
  console.log(`Prerendering ${posts.length} blog post(s)...`)

  const sitemapEntries = []
  const indexEntries = []
  let failures = 0

  for (const post of posts) {
    try {
      const full = await getBlogPost(post.slug)
      const { category, title } = splitCategoryFromTitle(full.title)
      const description = full.seoDescription || full.subtitle || full.excerpt || title
      const image = full.seoImageUrl || full.imageUrl || DEFAULT_OG_IMAGE
      const url = `${SITE_URL}/blog/${full.slug}`

      const head = buildHead({
        url,
        title: full.seoTitle || title,
        description,
        image,
        isDefaultImage: !(full.seoImageUrl || full.imageUrl),
        publishedAt: full.publishedAt,
      })
      const body = buildBodySnapshot({
        category,
        title,
        subtitle: full.subtitle,
        image: full.imageUrl,
        staticHtml: full.staticHtml,
      })

      const html = template.replace(SEO_BLOCK_RE, head).replace(PRERENDER_MARKER, body)

      const outDir = path.join(DIST_DIR, 'blog', full.slug)
      await mkdir(outDir, { recursive: true })
      await writeFile(path.join(outDir, 'index.html'), html)

      sitemapEntries.push({ url, publishedAt: full.publishedAt })
      indexEntries.push({ url, category, title, publishedAt: full.publishedAt, image: full.imageUrl, description })
    } catch (err) {
      failures++
      console.error(`Blog prerender: skipping "${post.slug}" (fetch failed).`, err)
    }
  }

  await updateSitemap(sitemapEntries)

  indexEntries.sort((a, b) => Number(b.publishedAt) - Number(a.publishedAt))

  const indexHtml = template
    .replace(SEO_BLOCK_RE, buildBlogIndexHead(indexEntries))
    .replace(PRERENDER_MARKER, buildBlogIndexBody(indexEntries))
  const blogDir = path.join(DIST_DIR, 'blog')
  await mkdir(blogDir, { recursive: true })
  await writeFile(path.join(blogDir, 'index.html'), indexHtml)
  await writeFile(path.join(blogDir, 'rss.xml'), buildRssFeed(indexEntries))

  console.log(
    `Done — wrote ${sitemapEntries.length}/${posts.length} static blog page(s) plus the blog index, updated sitemap.xml.` +
      (failures ? ` ${failures} post(s) skipped due to fetch errors.` : ''),
  )
}

// Anything reaching here (bad template markers, filesystem errors) is a
// real bug, not a transient upstream hiccup — that's already soft-failed
// above — so this fails the build loudly instead of shipping silently.
main().catch((err) => {
  console.error('Blog prerender failed unexpectedly:', err)
  process.exit(1)
})
