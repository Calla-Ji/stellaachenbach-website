import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { buttonClasses } from '../../lib/buttonStyles'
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

export function NewsletterList() {
  const [issues, setIssues] = useState(null)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('all')
  const navigate = useNavigate()

  useEffect(() => {
    supabase
      .from('newsletter_sends')
      .select('id, subject, status, recipient_count, sent_at, created_at')
      .order('created_at', { ascending: false })
      .then(({ data, error: fetchError }) => {
        if (fetchError) setError(fetchError.message)
        else setIssues(data)
      })
  }, [])

  async function handleNew() {
    const { data, error: insertError } = await supabase
      .from('newsletter_sends')
      .insert({ subject: '', body_json: { type: 'doc', content: [{ type: 'paragraph' }] }, body_html: '', status: 'draft' })
      .select('id')
      .single()
    if (insertError) {
      setError(insertError.message)
      return
    }
    navigate(`/admin/newsletter/${data.id}`)
  }

  const visibleIssues = issues ? (filter === 'all' ? issues : issues.filter((i) => i.status === filter)) : []

  return (
    <div>
      <div className="mb-6 flex items-start justify-between gap-4">
        <PageHeader topic="Admin" title="Newsletter" />
        <button type="button" onClick={handleNew} className={buttonClasses('dark', 'shrink-0')}>
          New newsletter
        </button>
      </div>

      {error && <p className="text-sm text-pink-dwarf">Couldn't load newsletters ({error}).</p>}
      {!error && !issues && <p className="text-sm text-wormhole">Loading...</p>}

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
                  <p className="mt-0.5 text-xs text-wormhole">
                    {issue.sent_at
                      ? `Sent ${formatDate(new Date(issue.sent_at).getTime())} to ${issue.recipient_count ?? 0} subscriber${issue.recipient_count === 1 ? '' : 's'}`
                      : `Created ${formatDate(new Date(issue.created_at).getTime())}`}
                  </p>
                </div>
                <span className={`font-display shrink-0 text-[11px] uppercase tracking-[0.15em] ${STATUS_STYLES[issue.status] ?? 'text-wormhole'}`}>
                  {issue.status}
                </span>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
