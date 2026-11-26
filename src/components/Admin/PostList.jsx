import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDate } from '../../lib/formatDate'
import { supabase } from '../../lib/supabaseClient'
import { PageHeader } from '../PageHeader'

const FILTERS = ['all', 'draft', 'scheduled', 'published']

const STATUS_STYLES = {
  draft: 'text-wormhole',
  scheduled: 'text-pink-dwarf',
  published: 'text-neutron',
}

export function PostList() {
  const [posts, setPosts] = useState(null)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('all')

  useEffect(() => {
    supabase
      .from('posts')
      .select('id, slug, title, status, hero_image_url, published_at, updated_at')
      .order('updated_at', { ascending: false })
      .then(({ data, error: fetchError }) => {
        if (fetchError) setError(fetchError.message)
        else setPosts(data)
      })
  }, [])

  return (
    <div>
      <div className="flex items-start justify-between">
        <PageHeader topic="Admin" title="Posts" />
        <Link
          to="/admin/posts/new"
          className="font-display mt-1 rounded-[4px] border border-neutron bg-neutron px-3 py-1.5 text-xs uppercase tracking-[0.1em] text-supernova transition-colors hover:bg-supernova hover:text-neutron"
        >
          New post
        </Link>
      </div>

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
            {posts.filter((p) => filter === 'all' || p.status === filter).length === 0 && (
              <p className="px-5 py-6 text-sm text-wormhole">No posts in this view.</p>
            )}
            {posts
              .filter((p) => filter === 'all' || p.status === filter)
              .map((post) => (
                <Link
                  key={post.id}
                  to={`/admin/posts/${post.id}`}
                  className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-neutron/[0.03]"
                >
                  {post.hero_image_url ? (
                    <img
                      src={post.hero_image_url}
                      alt=""
                      className="aspect-[2/1] h-14 w-24 shrink-0 rounded object-cover"
                    />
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
                </Link>
              ))}
          </div>
        </>
      )}
    </div>
  )
}
