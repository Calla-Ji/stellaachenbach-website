import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { buttonClasses } from '../../lib/buttonStyles'
import { formatDate } from '../../lib/formatDate'
import { supabase } from '../../lib/supabaseClient'
import { PageHeader } from '../PageHeader'

// post_views rows are never deleted, so any of these is just how far back
// the page queries/charts — not a retention limit on the underlying data.
const RANGE_OPTIONS = [30, 90, 180, 365]
const DEFAULT_RANGE_DAYS = 90
const TOP_POSTS_LIMIT = 10
const RECENT_SENDS_LIMIT = 10

function dayKey(date) {
  return date.toISOString().slice(0, 10)
}

function shortLabel(dayKeyStr) {
  const [, month, day] = dayKeyStr.split('-')
  return `${day}/${month}`
}

// A small headline number, not a chart — the right form when there's one
// value to read, not a trend (see dataviz skill's "choosing a form").
function StatTile({ label, value }) {
  return (
    <div className="rounded-[8px] border border-neutron/10 px-5 py-4">
      <p className="font-display text-[11px] uppercase tracking-[0.15em] text-pink-dwarf">{label}</p>
      <p className="font-display mt-1 text-2xl text-neutron">{value}</p>
    </div>
  )
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-[4px] border border-neutron/15 bg-supernova px-3 py-2 text-xs shadow-sm">
      <p className="text-wormhole">{label}</p>
      <p className="font-display text-neutron">{payload[0].value} view{payload[0].value === 1 ? '' : 's'}</p>
    </div>
  )
}

export function Analytics() {
  const [rangeDays, setRangeDays] = useState(DEFAULT_RANGE_DAYS)
  const [posts, setPosts] = useState(null)
  const [postViews, setPostViews] = useState(null)
  const [sends, setSends] = useState(null)
  const [clicks, setClicks] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    setPostViews(null)
    const sinceIso = new Date(Date.now() - rangeDays * 24 * 60 * 60 * 1000).toISOString()

    Promise.all([
      supabase.from('posts').select('id, title, slug, arweave_tx_id').is('deleted_at', null),
      supabase.from('post_views').select('post_id, viewed_at').gte('viewed_at', sinceIso),
      supabase.from('newsletter_sends').select('id, subject, sent_at, recipient_count').eq('status', 'sent').order('sent_at', { ascending: false }).limit(RECENT_SENDS_LIMIT),
      supabase.from('newsletter_clicks').select('send_id'),
    ]).then(([postsRes, viewsRes, sendsRes, clicksRes]) => {
      const firstError = postsRes.error || viewsRes.error || sendsRes.error || clicksRes.error
      if (firstError) {
        setError(firstError.message)
        return
      }
      setPosts(postsRes.data)
      setPostViews(viewsRes.data)
      setSends(sendsRes.data)
      setClicks(clicksRes.data)
    })
  }, [rangeDays])

  const loaded = posts && postViews && sends && clicks

  if (error) return <p className="text-sm text-pink-dwarf">Couldn't load analytics ({error}).</p>
  if (!loaded) return <p className="text-sm text-wormhole">Loading...</p>

  const postsById = new Map(posts.map((p) => [p.id, p]))

  // Daily counts across the whole selected range, zero-filled so a quiet day
  // shows as a real dip rather than a gap.
  const chartStart = new Date()
  chartStart.setHours(0, 0, 0, 0)
  chartStart.setDate(chartStart.getDate() - (rangeDays - 1))
  const dailyCounts = new Map()
  for (let i = 0; i < rangeDays; i++) {
    const d = new Date(chartStart)
    d.setDate(d.getDate() + i)
    dailyCounts.set(dayKey(d), 0)
  }
  postViews.forEach((v) => {
    const key = dayKey(new Date(v.viewed_at))
    if (dailyCounts.has(key)) dailyCounts.set(key, dailyCounts.get(key) + 1)
  })
  const chartData = [...dailyCounts.entries()].map(([key, views]) => ({ key, label: shortLabel(key), views }))
  // Keeps roughly 10 labeled ticks regardless of range length, instead of
  // cramming 365 labels on a year view.
  const tickInterval = Math.max(0, Math.ceil(chartData.length / 10) - 1)

  // Top posts by view count within the selected range.
  const viewCountsByPost = new Map()
  postViews.forEach((v) => {
    if (!v.post_id) return
    viewCountsByPost.set(v.post_id, (viewCountsByPost.get(v.post_id) ?? 0) + 1)
  })
  const topPosts = [...viewCountsByPost.entries()]
    .map(([postId, count]) => ({ post: postsById.get(postId), count }))
    .filter((row) => row.post)
    .sort((a, b) => b.count - a.count)
    .slice(0, TOP_POSTS_LIMIT)

  const clicksBySend = new Map()
  clicks.forEach((c) => clicksBySend.set(c.send_id, (clicksBySend.get(c.send_id) ?? 0) + 1))
  const mostRecentSend = sends[0]
  const mostRecentClicks = mostRecentSend ? (clicksBySend.get(mostRecentSend.id) ?? 0) : 0
  const mostRecentClickRate = mostRecentSend?.recipient_count ? Math.round((mostRecentClicks / mostRecentSend.recipient_count) * 100) : null

  const archivedCount = posts.filter((p) => p.arweave_tx_id).length

  return (
    <div>
      <PageHeader topic="Admin" title="Analytics" description="Blog-specific metrics — general traffic lives in Google Analytics." />

      <div className="mb-10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1">
          {RANGE_OPTIONS.map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRangeDays(days)}
              className={`font-display rounded-[4px] border px-3 py-1 text-xs uppercase tracking-[0.1em] transition-colors ${
                rangeDays === days ? 'border-neutron bg-neutron text-supernova' : 'border-neutron/20 text-wormhole hover:border-neutron/40'
              }`}
            >
              {days}d
            </button>
          ))}
        </div>
        <a href="https://analytics.google.com/" target="_blank" rel="noopener noreferrer" className={buttonClasses('dark')}>
          Open Google Analytics
        </a>
      </div>

      <div className="mb-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile label={`Views, last ${rangeDays}d`} value={postViews.length} />
        <StatTile label="Last send clicks" value={mostRecentClickRate === null ? mostRecentClicks : `${mostRecentClicks} (${mostRecentClickRate}%)`} />
        <StatTile label="Posts archived" value={`${archivedCount} / ${posts.length}`} />
      </div>

      <div className="mb-10">
        <h2 className="font-display mb-4 text-sm uppercase tracking-[0.15em] text-neutron">Post views — last {rangeDays} days</h2>
        <div className="h-64 rounded-[8px] border border-neutron/10 p-4">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#131718" strokeOpacity={0.08} />
              <XAxis dataKey="label" interval={tickInterval} tick={{ fontSize: 11, fill: '#4E5455' }} axisLine={{ stroke: '#131718', strokeOpacity: 0.15 }} tickLine={false} />
              <YAxis allowDecimals={false} width={28} tick={{ fontSize: 11, fill: '#4E5455' }} axisLine={false} tickLine={false} />
              <Tooltip content={<ChartTooltip />} />
              <Line type="monotone" dataKey="views" stroke="#131718" strokeWidth={2} dot={false} activeDot={{ r: 4, fill: '#131718' }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="mb-10">
        <h2 className="font-display mb-4 text-sm uppercase tracking-[0.15em] text-neutron">Top posts ({rangeDays} days)</h2>
        <div className="divide-y divide-neutron/10 rounded-[8px] border border-neutron/10">
          {topPosts.length === 0 && <p className="px-5 py-6 text-sm text-wormhole">No views logged yet.</p>}
          {topPosts.map(({ post, count }) => (
            <Link key={post.id} to={`/admin/posts/${post.id}`} className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-neutron/[0.03]">
              <p className="min-w-0 flex-1 truncate text-sm text-neutron">{post.title}</p>
              <p className="font-display shrink-0 text-xs text-wormhole">{count} view{count === 1 ? '' : 's'}</p>
            </Link>
          ))}
        </div>
      </div>

      <div>
        <h2 className="font-display mb-4 text-sm uppercase tracking-[0.15em] text-neutron">Newsletter sends</h2>
        <div className="divide-y divide-neutron/10 rounded-[8px] border border-neutron/10">
          {sends.length === 0 && <p className="px-5 py-6 text-sm text-wormhole">No newsletters sent yet.</p>}
          {sends.map((send) => {
            const sendClicks = clicksBySend.get(send.id) ?? 0
            const rate = send.recipient_count ? Math.round((sendClicks / send.recipient_count) * 100) : null
            return (
              <div key={send.id} className="flex items-center gap-4 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-neutron">{send.subject || 'Untitled newsletter'}</p>
                  <p className="mt-0.5 truncate text-xs text-wormhole">
                    Sent {formatDate(new Date(send.sent_at).getTime())} to {send.recipient_count ?? 0} subscriber{send.recipient_count === 1 ? '' : 's'}
                  </p>
                </div>
                <p className="font-display shrink-0 text-xs text-wormhole">
                  {sendClicks} click{sendClicks === 1 ? '' : 's'}{rate !== null && ` (${rate}%)`}
                </p>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
