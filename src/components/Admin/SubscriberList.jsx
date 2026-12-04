import { useEffect, useRef, useState } from 'react'
import { buttonClasses } from '../../lib/buttonStyles'
import { parseCsv } from '../../lib/csv'
import { isValidEmail } from '../../lib/email'
import { formatDate } from '../../lib/formatDate'
import { mapParagraphSubscriberRow } from '../../lib/paragraphSubscribers'
import { supabase } from '../../lib/supabaseClient'
import { resolveWalletInput } from '../../lib/wallet'
import { PageHeader } from '../PageHeader'

const FILTERS = ['all', 'pending', 'active', 'unsubscribed', 'bounced', 'complained']

const STATUS_STYLES = {
  pending: 'text-wormhole',
  active: 'text-neutron',
  unsubscribed: 'text-pink-dwarf',
  bounced: 'text-pink-dwarf',
  complained: 'text-pink-dwarf',
}

const ACTION_BUTTON_CLASSES = 'font-display shrink-0 text-[11px] uppercase tracking-[0.15em] text-wormhole hover:text-neutron'

// Same height as the pill buttons (h-10) so a text input sitting next to one
// in a form row lines up exactly instead of looking shorter.
const FORM_INPUT_CLASSES = 'h-10 min-w-0 flex-1 rounded-[4px] border border-neutron/20 px-3 text-sm text-neutron outline-none focus:border-neutron/40'

// Manually-added subscribers (one at a time, or in bulk via the Paragraph
// CSV import below) are marked active + consented/confirmed immediately —
// there's no double opt-in flow built yet (that's the Resend/newsletter
// work, still "Soon"), and these are already-consenting people from an
// existing list, not new public signups going through a confirmation email.
//
// Email isn't required on its own here (same as the public subscribe
// form) — only one of email/wallet has to be given, so an Ethermail-only
// person with no classic inbox can still be added. Enforced at the DB
// level too (a check constraint), not just in this form.
export function SubscriberList() {
  const [subscribers, setSubscribers] = useState(null)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('all')
  const [emailDraft, setEmailDraft] = useState('')
  const [nameDraft, setNameDraft] = useState('')
  const [walletDraft, setWalletDraft] = useState('')
  const [addState, setAddState] = useState('idle') // idle | working | error
  const [addMessage, setAddMessage] = useState('')
  const [importState, setImportState] = useState('idle') // idle | working | error
  const [importMessage, setImportMessage] = useState('')
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const fileInputRef = useRef(null)

  function loadSubscribers() {
    return supabase
      .from('subscribers')
      .select('*')
      .order('created_at', { ascending: false })
      .then(({ data, error: fetchError }) => {
        if (fetchError) setError(fetchError.message)
        else setSubscribers(data)
      })
  }

  useEffect(() => {
    loadSubscribers()
  }, [])

  async function handleAdd(event) {
    event.preventDefault()
    const email = emailDraft.trim().toLowerCase()
    if (!email && !walletDraft.trim()) {
      setAddState('error')
      setAddMessage('Enter an email or a wallet address.')
      return
    }
    if (email && !isValidEmail(email)) {
      setAddState('error')
      setAddMessage('That doesn’t look like a real email address.')
      return
    }
    setAddState('working')
    setAddMessage('')
    let walletAddress
    try {
      walletAddress = await resolveWalletInput(walletDraft)
    } catch (err) {
      setAddState('error')
      setAddMessage(err.message)
      return
    }
    const nowIso = new Date().toISOString()
    const { data, error: insertError } = await supabase
      .from('subscribers')
      .insert({
        email: email || null,
        name: nameDraft.trim() || null,
        wallet_address: walletAddress,
        status: 'active',
        source: 'manual',
        consent_at: nowIso,
        confirmed_at: nowIso,
      })
      .select()
      .single()
    if (insertError) {
      setAddState('error')
      setAddMessage(insertError.code === '23505' ? 'That email is already on the list.' : insertError.message)
      return
    }
    setSubscribers((prev) => [data, ...(prev ?? [])])
    setEmailDraft('')
    setNameDraft('')
    setWalletDraft('')
    setAddState('idle')
  }

  async function handleImportFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setImportState('working')
    setImportMessage('')
    try {
      const text = await file.text()
      const rows = parseCsv(text).map(mapParagraphSubscriberRow).filter(Boolean)
      if (!rows.length) throw new Error('No usable rows found in that file.')
      const { data, error: importError } = await supabase
        .from('subscribers')
        .upsert(rows, { onConflict: 'email', ignoreDuplicates: true })
        .select('email')
      if (importError) throw new Error(importError.message)
      await loadSubscribers()
      const added = data?.length ?? 0
      setImportState('idle')
      setImportMessage(`Imported ${added} new subscriber${added === 1 ? '' : 's'} (${rows.length - added} already on the list, skipped).`)
    } catch (err) {
      setImportState('error')
      setImportMessage(err.message)
    }
  }

  async function setStatus(subscriber, status) {
    const extra = { unsubscribed_at: status === 'unsubscribed' ? new Date().toISOString() : null }
    // Flipping pending -> active manually (wallet-only signups, or an
    // override) — confirmed_at would otherwise stay null forever even
    // though the row is now active.
    if (status === 'active' && !subscriber.confirmed_at) extra.confirmed_at = new Date().toISOString()
    const { error: updateError } = await supabase.from('subscribers').update({ status, ...extra }).eq('id', subscriber.id)
    if (updateError) {
      setError(updateError.message)
      return
    }
    setSubscribers((prev) => prev.map((s) => (s.id === subscriber.id ? { ...s, status, ...extra } : s)))
  }

  async function handleDeleteForever(subscriber) {
    if (!window.confirm(`Permanently remove ${subscriber.email ?? subscriber.wallet_address}? This can't be undone.`)) return
    const { error: deleteError } = await supabase.from('subscribers').delete().eq('id', subscriber.id)
    if (deleteError) {
      setError(deleteError.message)
      return
    }
    setSubscribers((prev) => prev.filter((s) => s.id !== subscriber.id))
    setSelectedIds((prev) => {
      const next = new Set(prev)
      next.delete(subscriber.id)
      return next
    })
  }

  async function handleBulkDelete() {
    const ids = [...selectedIds]
    if (!ids.length) return
    if (!window.confirm(`Permanently remove ${ids.length} subscriber${ids.length === 1 ? '' : 's'}? This can't be undone.`)) return
    const { error: deleteError } = await supabase.from('subscribers').delete().in('id', ids)
    if (deleteError) {
      setError(deleteError.message)
      return
    }
    setSubscribers((prev) => prev.filter((s) => !selectedIds.has(s.id)))
    setSelectedIds(new Set())
  }

  function toggleSelected(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleSelectAllVisible(checked) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      visibleSubscribers.forEach((s) => (checked ? next.add(s.id) : next.delete(s.id)))
      return next
    })
  }

  function changeFilter(next) {
    setFilter(next)
    setSelectedIds(new Set())
  }

  const visibleSubscribers = subscribers ? (filter === 'all' ? subscribers : subscribers.filter((s) => s.status === filter)) : []
  const activeCount = subscribers?.filter((s) => s.status === 'active').length ?? 0
  const allVisibleSelected = visibleSubscribers.length > 0 && visibleSubscribers.every((s) => selectedIds.has(s.id))

  // Email can't actually duplicate (a database-level unique constraint, plus
  // both the manual-add form and the CSV importer normalize it before
  // writing) — the real overlap risk is the same wallet address resubscribing
  // under a second email, which nothing currently prevents. Flagged here so
  // it can be verified before a bulk delete, not silently acted on.
  const walletCounts = new Map()
  subscribers?.forEach((s) => {
    if (s.wallet_address) walletCounts.set(s.wallet_address, (walletCounts.get(s.wallet_address) ?? 0) + 1)
  })
  const duplicateWalletIds = new Set(subscribers?.filter((s) => s.wallet_address && walletCounts.get(s.wallet_address) > 1).map((s) => s.id))

  return (
    <div>
      <PageHeader
        topic="Admin"
        title="Subscribers"
        description={subscribers ? `${activeCount} active of ${subscribers.length} total.` : undefined}
      />

      <form onSubmit={handleAdd} className="mb-4 flex flex-wrap items-start gap-3">
        <input type="email" value={emailDraft} onChange={(e) => setEmailDraft(e.target.value)} placeholder="name@example.com" className={FORM_INPUT_CLASSES} />
        <input value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} placeholder="Name (optional)" className={FORM_INPUT_CLASSES} />
        <input
          value={walletDraft}
          onChange={(e) => setWalletDraft(e.target.value)}
          placeholder="0x wallet or name.eth"
          className={`${FORM_INPUT_CLASSES} font-mono`}
        />
        <button type="submit" disabled={addState === 'working'} className={buttonClasses('dark')}>
          Add subscriber
        </button>
        {addMessage && <span className="w-full text-xs text-pink-dwarf">{addMessage}</span>}
      </form>

      <div className="mb-8 flex items-center gap-3">
        <button type="button" onClick={() => fileInputRef.current?.click()} disabled={importState === 'working'} className={buttonClasses('dark')}>
          {importState === 'working' ? 'Importing...' : 'Import Paragraph CSV'}
        </button>
        <input ref={fileInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleImportFile} />
        {importMessage && <span className={`text-xs ${importState === 'error' ? 'text-pink-dwarf' : 'text-wormhole'}`}>{importMessage}</span>}
      </div>

      {error && <p className="text-sm text-pink-dwarf">Couldn't load subscribers ({error}).</p>}
      {!error && !subscribers && <p className="text-sm text-wormhole">Loading...</p>}

      {subscribers && (
        <>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1">
              {FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => changeFilter(f)}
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

            {selectedIds.size > 0 && (
              <div className="flex items-center gap-3">
                <span className="text-xs text-wormhole">{selectedIds.size} selected</span>
                <button type="button" onClick={handleBulkDelete} className={buttonClasses('danger')}>
                  Delete selected
                </button>
              </div>
            )}
          </div>

          <div className="divide-y divide-neutron/10 rounded-[8px] border border-neutron/10">
            {visibleSubscribers.length === 0 && <p className="px-5 py-6 text-sm text-wormhole">No subscribers in this view.</p>}

            {visibleSubscribers.length > 0 && (
              <div className="flex items-center gap-4 px-5 py-2">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={(e) => toggleSelectAllVisible(e.target.checked)}
                  aria-label="Select all visible subscribers"
                  className="checkbox-pink"
                />
                <span className="text-xs text-wormhole">Select all</span>
              </div>
            )}

            {visibleSubscribers.map((subscriber) => {
              // Wallet-only subscribers (no email) use the wallet as their
              // primary identifier instead — shown once, not duplicated in
              // both the name line and the details line below it.
              const primary = subscriber.email ?? subscriber.wallet_address ?? 'Unknown'
              const walletInDetails = subscriber.wallet_address && subscriber.email
              return (
                <div key={subscriber.id} className="flex items-center gap-4 px-5 py-3">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(subscriber.id)}
                    onChange={() => toggleSelected(subscriber.id)}
                    aria-label={`Select ${primary}`}
                    className="checkbox-pink shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-neutron">{subscriber.name ? `${subscriber.name} — ${primary}` : primary}</p>
                    <p className="mt-0.5 truncate text-xs text-wormhole">
                      Added {formatDate(new Date(subscriber.created_at).getTime())}
                      {subscriber.source ? ` — ${subscriber.source}` : ''}
                      {walletInDetails ? ` — ${subscriber.wallet_address}` : ''}
                    </p>
                  </div>
                  {duplicateWalletIds.has(subscriber.id) && (
                    <span
                      className="font-display shrink-0 rounded-[3px] border border-dashed border-pink-dwarf/60 px-1.5 text-[9px] uppercase tracking-[0.1em] text-pink-dwarf"
                      title="This wallet address is also used by another subscriber — verify before deleting either one."
                    >
                      Duplicate wallet
                    </span>
                  )}
                  <span className={`font-display shrink-0 text-[11px] uppercase tracking-[0.15em] ${STATUS_STYLES[subscriber.status] ?? 'text-wormhole'}`}>
                    {subscriber.status}
                  </span>
                  {subscriber.status === 'unsubscribed' ? (
                    <button type="button" onClick={() => setStatus(subscriber, 'active')} className={ACTION_BUTTON_CLASSES}>
                      Reactivate
                    </button>
                  ) : subscriber.status === 'pending' ? (
                    // Wallet-only signups have no confirm email to click —
                    // this is their only path to active. Email signups
                    // normally confirm themselves via that link, but this
                    // still works as a manual override if needed.
                    <button type="button" onClick={() => setStatus(subscriber, 'active')} className={ACTION_BUTTON_CLASSES}>
                      Activate
                    </button>
                  ) : (
                    <button type="button" onClick={() => setStatus(subscriber, 'unsubscribed')} className={ACTION_BUTTON_CLASSES}>
                      Unsubscribe
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteForever(subscriber)}
                    className="font-display shrink-0 text-[11px] uppercase tracking-[0.15em] text-pink-dwarf hover:text-neutron"
                  >
                    Delete
                  </button>
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
