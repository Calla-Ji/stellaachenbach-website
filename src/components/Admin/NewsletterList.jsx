import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { formatDate } from '../../lib/formatDate'
import { supabase } from '../../lib/supabaseClient'
import { PageHeader } from '../PageHeader'

const FILTERS = ['all', 'draft', 'sent', 'failed']

const STATUS_STYLES = {
  draft: 'text-wormhole',
  sending: 'text-pink-dwarf',
  sent: 'text-neutron',
  failed: 'text-pink-dwarf',
}

const ROW_BUTTON_CLASSES = 'font-display shrink-0 text-[11px] uppercase tracking-[0.15em] text-wormhole hover:text-neutron'

export function NewsletterList() {
  const [issues, setIssues] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [filter, setFilter] = useState('all')
  const navigate = useNavigate()

  useEffect(() => {
    supabase
      .from('newsletter_sends')
      .select('*, posts(title)')
      .order('created_at', { ascending: false })
      .then(({ data, error: fetchError }) => {
        if (fetchError) setLoadError(fetchError.message)
        else setIssues(data)
      })
  }, [])

  async function handleDuplicate(event, issue) {
    event.preventDefault()
    event.stopPropagation()
    const { data, error: insertError } = await supabase
      .from('newsletter_sends')
      .insert({
        subject: issue.subject ? `${issue.subject} (copy)` : '',
        hero_image_url: issue.hero_image_url,
        post_id: issue.post_id,
        body_json: issue.body_json,
        body_html: issue.body_html,
        status: 'draft',
      })
      .select('id')
      .single()
    if (insertError) {
      setActionError(`Couldn't duplicate that newsletter (${insertError.message}).`)
      return
    }
    navigate(`/admin/newsletter/${data.id}`)
  }

  async function handleDelete(event, issue) {
    event.preventDefault()
    event.stopPropagation()
    if (!window.confirm(`Permanently delete "${issue.subject || 'Untitled newsletter'}"? This can't be undone.`)) return
    setActionError(null)
    const { error: deleteError } = await supabase.from('newsletter_sends').delete().eq('id', issue.id)
    if (deleteError) {
      setActionError(`Couldn't delete that newsletter (${deleteError.message}).`)
      return
    }
    setIssues((prev) => prev.filter((i) => i.id !== issue.id))
  }

  const visibleIssues = issues ? (filter === 'all' ? issues : issues.filter((i) => i.status === filter)) : []

  return (
    <div>
      <PageHeader topic="Admin" title="Newsletter Overview" />

      {loadError && <p className="text-sm text-pink-dwarf">Couldn't load newsletters ({loadError}).</p>}
      {actionError && <p className="text-sm text-pink-dwarf">{actionError}</p>}
      {!loadError && !issues && <p className="text-sm text-wormhole">Loading...</p>}

      {issues && (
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
            {visibleIssues.length === 0 && <p className="px-5 py-6 text-sm text-wormhole">No newsletters in this view.</p>}

            {visibleIssues.map((issue) => (
              <Link
                key={issue.id}
                to={`/admin/newsletter/${issue.id}`}
                className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-neutron/[0.03]"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-neutron">{issue.subject || 'Untitled newsletter'}</p>
                  <p className="mt-0.5 truncate text-xs text-wormhole">
                    {issue.sent_at
                      ? `Sent ${formatDate(new Date(issue.sent_at).getTime())} to ${issue.recipient_count ?? 0} subscriber${issue.recipient_count === 1 ? '' : 's'}`
                      : `Created ${formatDate(new Date(issue.created_at).getTime())}`}
                    {issue.posts?.title && ` · Drafted from: ${issue.posts.title}`}
                  </p>
                </div>
                <span className={`font-display shrink-0 text-[11px] uppercase tracking-[0.15em] ${STATUS_STYLES[issue.status] ?? 'text-wormhole'}`}>
                  {issue.status}
                </span>
                <button type="button" onClick={(e) => handleDuplicate(e, issue)} className={ROW_BUTTON_CLASSES}>
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={(e) => handleDelete(e, issue)}
                  className="font-display shrink-0 text-[11px] uppercase tracking-[0.15em] text-pink-dwarf hover:text-neutron"
                >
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
