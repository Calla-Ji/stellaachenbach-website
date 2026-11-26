import { useEffect, useState } from 'react'
import { formatDate } from '../../lib/formatDate'
import { supabase } from '../../lib/supabaseClient'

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
      .select('id, slug, title, status, published_at, updated_at')
      .order('updated_at', { ascending: false })
      .then(({ data, error: fetchError }) => {
        if (fetchError) setError(fetchError.message)
        else setPosts(data)
      })
  }, [])

  if (error) return <p className="text-sm text-pink-dwarf">Couldn't load posts ({error}).</p>
  if (!posts) return <p className="text-sm text-wormhole">Loading...</p>

  const filtered = filter === 'all' ? posts : posts.filter((p) => p.status === filter)

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl uppercase tracking-tight text-neutron">Posts</h1>
        <div className="flex gap-1">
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
      </div>

      <div className="divide-y divide-neutron/10 rounded-[8px] border border-neutron/10">
        {filtered.length === 0 && <p className="px-5 py-6 text-sm text-wormhole">No posts in this view.</p>}
        {filtered.map((post) => (
          <div key={post.id} className="flex items-center justify-between gap-4 px-5 py-4">
            <div className="min-w-0">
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
          </div>
        ))}
      </div>
    </div>
  )
}
