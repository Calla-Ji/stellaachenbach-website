import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDate } from '../../lib/formatDate'
import { supabase } from '../../lib/supabaseClient'
import { triggerRebuild } from '../../lib/triggerRebuild'
import { PageHeader } from '../PageHeader'

const FILTERS = ['all', 'draft', 'scheduled', 'published', 'trash']
const TRASH_RETENTION_DAYS = 30
const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000

const STATUS_STYLES = {
  draft: 'text-wormhole',
  scheduled: 'text-pink-dwarf',
  published: 'text-neutron',
}

const ROW_BUTTON_CLASSES = 'font-display shrink-0 text-[11px] uppercase tracking-[0.15em] text-wormhole hover:text-neutron'

function daysRemaining(deletedAt) {
  const elapsedMs = Date.now() - new Date(deletedAt).getTime()
  return Math.max(0, TRASH_RETENTION_DAYS - Math.floor(elapsedMs / (24 * 60 * 60 * 1000)))
}

export function PostList() {
  const [posts, setPosts] = useState(null)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('all')

  // Lazy purge: anything trashed past the retention window gets permanently
  // deleted the next time anyone opens Post Overview, rather than running a
  // background cron job for it — simplest option, at the cost of only
  // purging when the admin is actually opened.
  useEffect(() => {
    const cutoff = new Date(Date.now() - TRASH_RETENTION_MS).toISOString()
    supabase
      .from('posts')
      .delete()
      .lt('deleted_at', cutoff)
      .then(() =>
        supabase
          .from('posts')
          .select('id, slug, title, status, hero_image_url, published_at, updated_at, deleted_at')
          // Primary sort is the actual publish date, not last-edited time —
          // editing an old post (or re-importing it) shouldn't make it jump
          // to the top of the list. Drafts have no published_at yet, so they
          // sort after everything published/scheduled, ordered among
          // themselves by recency.
          .order('published_at', { ascending: false, nullsFirst: false })
          .order('updated_at', { ascending: false }),
      )
      .then(({ data, error: fetchError }) => {
        if (fetchError) setError(fetchError.message)
        else setPosts(data)
      })
  }, [])

  async function handleTrash(event, post) {
    event.preventDefault()
    event.stopPropagation()
    if (!window.confirm(`Move "${post.title}" to Trash? It stays recoverable there for ${TRASH_RETENTION_DAYS} days.`)) return
    const deletedAt = new Date().toISOString()
    const { error: updateError } = await supabase.from('posts').update({ deleted_at: deletedAt }).eq('id', post.id)
    if (updateError) {
      setError(updateError.message)
      return
    }
    if (post.status === 'published') {
      try {
        await triggerRebuild()
      } catch {
        // Non-fatal — it's already out of the admin's active views either way.
      }
    }
    setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, deleted_at: deletedAt } : p)))
  }

  async function handleRestore(event, post) {
    event.preventDefault()
    event.stopPropagation()
    const { error: updateError } = await supabase.from('posts').update({ deleted_at: null }).eq('id', post.id)
    if (updateError) {
      setError(updateError.message)
      return
    }
    if (post.status === 'published') {
      try {
        await triggerRebuild()
      } catch {
        // Non-fatal — the row's already restored; a manual rebuild from the editor covers this.
      }
    }
    setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, deleted_at: null } : p)))
  }

  async function handleDeleteForever(event, post) {
    event.preventDefault()
    event.stopPropagation()
    if (!window.confirm(`Permanently delete "${post.title}"? This can't be undone.`)) return
    const { error: deleteError } = await supabase.from('posts').delete().eq('id', post.id)
    if (deleteError) {
      setError(deleteError.message)
      return
    }
    setPosts((prev) => prev.filter((p) => p.id !== post.id))
  }

  const visiblePosts = posts
    ? filter === 'trash'
      ? posts.filter((p) => p.deleted_at)
      : posts.filter((p) => !p.deleted_at && (filter === 'all' || p.status === filter))
    : []

  return (
    <div>
      <PageHeader topic="Admin" title="Post Overview" />

      {error && <p className="text-sm text-pink-dwarf">Couldn't load posts ({error}).</p>}
      {!error && !posts && <p className="text-sm text-wormhole">Loading...</p>}

      {posts && (
        <>
          <div className="mb-6 flex gap-1">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`font-display rounded-[4px] border px-3 py-1 text-xs uppercase tracking-[0.1em] transition-colors ${
                  filter === f
                    ? 'border-neutron bg-neutron text-supernova'
                    : 'border-neutron/20 text-wormhole hover:border-neutron/40'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="divide-y divide-neutron/10 rounded-[8px] border border-neutron/10">
            {visiblePosts.length === 0 && <p className="px-5 py-6 text-sm text-wormhole">No posts in this view.</p>}

            {filter === 'trash'
              ? visiblePosts.map((post) => (
                  <div key={post.id} className="flex items-center gap-4 px-5 py-3">
                    {post.hero_image_url ? (
                      <img src={post.hero_image_url} alt="" className="aspect-[2/1] h-14 w-24 shrink-0 rounded object-cover" />
                    ) : (
                      <div className="aspect-[2/1] h-14 w-24 shrink-0 rounded bg-neutron/10" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-neutron">{post.title}</p>
                      <p className="mt-0.5 text-xs text-wormhole">
                        Trashed {formatDate(new Date(post.deleted_at).getTime())} — {daysRemaining(post.deleted_at)} day
                        {daysRemaining(post.deleted_at) === 1 ? '' : 's'} left
                      </p>
                    </div>
                    <button type="button" onClick={(e) => handleRestore(e, post)} className={ROW_BUTTON_CLASSES}>
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteForever(e, post)}
                      className="font-display shrink-0 text-[11px] uppercase tracking-[0.15em] text-pink-dwarf hover:text-neutron"
                    >
                      Delete forever
                    </button>
                  </div>
                ))
              : visiblePosts.map((post) => (
                  <Link
                    key={post.id}
                    to={`/admin/posts/${post.id}`}
                    className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-neutron/[0.03]"
                  >
                    {post.hero_image_url ? (
                      <img src={post.hero_image_url} alt="" className="aspect-[2/1] h-14 w-24 shrink-0 rounded object-cover" />
                    ) : (
                      <div className="aspect-[2/1] h-14 w-24 shrink-0 rounded bg-neutron/10" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-neutron">{post.title}</p>
                      <p className="mt-0.5 text-xs text-wormhole">
                        {post.published_at ? formatDate(new Date(post.published_at).getTime()) : 'no publish date'}
                      </p>
                    </div>
                    <span
                      className={`font-display shrink-0 text-[11px] uppercase tracking-[0.15em] ${STATUS_STYLES[post.status] ?? 'text-wormhole'}`}
                    >
                      {post.status}
                    </span>
                    <button type="button" onClick={(e) => handleTrash(e, post)} className={ROW_BUTTON_CLASSES}>
                      Delete
                    </button>
                  </Link>
                ))}
          </div>
        </>
      )}
    </div>
  )
}
