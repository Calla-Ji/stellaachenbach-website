import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { excerptFromHtml } from '../lib/excerpt'
import { formatDate } from '../lib/formatDate'
import { getBlogPost, listBlogPosts } from '../lib/blogApi'
import { splitCategoryFromTitle } from '../lib/postTitle'
import { useDocumentMeta } from '../lib/useDocumentMeta'
import { BlogHero } from './BlogHero'
import { LoadingScreen } from './LoadingScreen'
import { ReadNowButton } from './ReadNowButton'
import { WipeReveal } from './WipeReveal'

export function BlogIndex() {
  const [posts, setPosts] = useState(null)
  const [bodiesBySlug, setBodiesBySlug] = useState({})
  const [error, setError] = useState(null)
  const [searchParams] = useSearchParams()

  useDocumentMeta({
    title: 'Blog — Stella Achenbach',
    description: 'Writing on design, technology, and the projects in between.',
  })

  useEffect(() => {
    listBlogPosts()
      .then(async (items) => {
        const sorted = items.sort((a, b) => Number(b.publishedAt) - Number(a.publishedAt))
        const bodies = await Promise.all(
          sorted.map((post) =>
            getBlogPost(post.slug)
              .then((full) => full.staticHtml)
              .catch(() => ''),
          ),
        )
        setPosts(sorted)
        setBodiesBySlug(Object.fromEntries(sorted.map((post, i) => [post.slug, bodies[i]])))
      })
      .catch((err) => setError(err.message))
  }, [])

  if (error) {
    return (
      <section className="mx-auto max-w-3xl px-6 py-20">
        <p className="text-sm text-wormhole">Couldn't load the blog right now ({error}).</p>
      </section>
    )
  }

  if (!posts) {
    return <LoadingScreen />
  }

  const topicFilter = searchParams.get('topic') || ''
  const hasActiveFilter = Boolean(topicFilter)

  // The first result keeps the pinned-hero treatment even under a filter —
  // it's just "whichever result is first" instead of "most recent overall".
  const filtered = hasActiveFilter
    ? posts.filter((post) => splitCategoryFromTitle(post.title).category === topicFilter)
    : posts

  const [pinned, ...rest] = filtered

  return (
    <WipeReveal>
      <section>
        {pinned && (
          <PinnedPost post={pinned} excerpt={excerptFromHtml(bodiesBySlug[pinned.slug]) || pinned.subtitle || ''} />
        )}

        {hasActiveFilter && filtered.length === 0 && (
          <p className="mx-auto max-w-3xl px-6 py-16 text-sm text-wormhole">No articles match that topic.</p>
        )}

        {/* A bounded-card grid rather than a single-column list — each story
            gets a hard edge (the card's own border) so a mixed run of
            headlines reads as discrete, scannable units, the way a
            newspaper/magazine front page chunks its index instead of
            running everything down one column. */}
        <div className="mx-auto max-w-6xl px-6 py-16 sm:px-14">
          <div className="grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((post) => {
              const { category, title } = splitCategoryFromTitle(post.title)
              const excerpt = excerptFromHtml(bodiesBySlug[post.slug], 3) || post.subtitle || ''
              return (
                <article
                  key={post.id}
                  className="flex h-full flex-col overflow-hidden rounded-[4px] border border-neutron/10 shadow-[0_8px_20px_-6px_rgba(19,23,24,0.18)]"
                >
                  {post.imageUrl && <img src={post.imageUrl} alt={title} className="block w-full" />}
                  <div className="flex flex-1 flex-col p-5">
                    <p className="font-display mb-1.5 flex items-center gap-2 text-[11px] uppercase tracking-[0.15em] text-wormhole">
                      {category && <span className="text-pink-dwarf">{`// ${category}`}</span>}
                      <span>{formatDate(post.publishedAt)}</span>
                    </p>
                    <h2 className="font-display mb-2 text-base uppercase tracking-tight text-neutron">{title}</h2>
                    {excerpt && <p className="mb-4 line-clamp-3 text-sm leading-relaxed text-wormhole">{excerpt}</p>}
                    <div className="mt-auto pt-2">
                      <ReadNowButton slug={post.slug} variant="dark" />
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      </section>
    </WipeReveal>
  )
}

// The image itself isn't a link — only the "Read Now" button is. Text just
// renders in place; the page's own WipeReveal already covers the reveal.
function PinnedPost({ post, excerpt }) {
  const { category, title } = splitCategoryFromTitle(post.title)

  return (
    <BlogHero imageUrl={post.imageUrl} category={category} title={title} subtitle={excerpt}>
      <ReadNowButton slug={post.slug} />
    </BlogHero>
  )
}
