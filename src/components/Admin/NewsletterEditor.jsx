import { EditorContent, useEditor } from '@tiptap/react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { buttonClasses } from '../../lib/buttonStyles'
import { flattenImageBackground } from '../../lib/flattenImage'
import { formatDate } from '../../lib/formatDate'
import { uploadPostImage } from '../../lib/postImages'
import { supabase } from '../../lib/supabaseClient'
import { newsletterEditorExtensions } from '../../lib/tiptap/newsletterExtensions'
import { PageHeader } from '../PageHeader'
import { NewsletterPreview } from './NewsletterPreview'
import { NewsletterToolbar } from './NewsletterToolbar'
import { TableBubbleMenu } from './TableBubbleMenu'

const AUTOSAVE_DELAY_MS = 1500
const SAVE_LABELS = { idle: '', saving: 'Saving...', saved: 'Saved', error: "Couldn't save" }
// Matches the email's own background — see send-newsletter's template —
// so a flattened transparent image blends in rather than showing a visible
// edge against it.
const EMAIL_BACKGROUND = '#FEE6EA'

const STATUS_STYLES = {
  draft: 'text-wormhole',
  sending: 'text-pink-dwarf',
  sent: 'text-neutron',
  failed: 'text-pink-dwarf',
}

export function NewsletterEditor() {
  const { id } = useParams()
  const fileInputRef = useRef(null)
  const galleryInputRef = useRef(null)
  const heroFileInputRef = useRef(null)

  const [issue, setIssue] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [subject, setSubject] = useState('')
  const [heroImageUrl, setHeroImageUrl] = useState('')
  const [uploadingHero, setUploadingHero] = useState(false)
  const [saveState, setSaveState] = useState('idle')
  const [sendState, setSendState] = useState('idle') // idle | working | error
  const [sendMessage, setSendMessage] = useState('')
  const [testState, setTestState] = useState('idle') // idle | working | error
  const [testMessage, setTestMessage] = useState('')
  const [activeCount, setActiveCount] = useState(null)
  const [contentVersion, setContentVersion] = useState(0)

  const editor = useEditor({
    extensions: newsletterEditorExtensions,
    content: '',
    editorProps: {
      attributes: { 'data-gramm': 'false', 'data-gramm_editor': 'false', 'data-enable-grammarly': 'false' },
    },
  })

  useEffect(() => {
    if (!editor) return
    const bump = () => setContentVersion((v) => v + 1)
    editor.on('update', bump)
    return () => editor.off('update', bump)
  }, [editor])

  useEffect(() => {
    let cancelled = false
    supabase
      .from('newsletter_sends')
      .select('*, posts(title)')
      .eq('id', id)
      .single()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) setLoadError(error.message)
        else setIssue(data)
      })
    supabase
      .from('subscribers')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'active')
      .then(({ count }) => {
        if (!cancelled) setActiveCount(count ?? 0)
      })
    return () => {
      cancelled = true
    }
  }, [id])

  useEffect(() => {
    if (!issue || !editor) return
    setSubject(issue.subject ?? '')
    setHeroImageUrl(issue.hero_image_url ?? '')
    // A sent issue renders as a static NewsletterPreview below instead (see
    // the render branch) — the editor never even receives its content, so
    // there's nothing for the autosave effect to pick up and overwrite the
    // sent record with. Loading content into the editor fires its own
    // 'update' event, which is exactly what caused that bug in the first
    // place when this unconditionally called setContent for every issue.
    if (issue.status !== 'sent') editor.commands.setContent(issue.body_json ?? '')
  }, [issue, editor])

  async function save(extra = {}) {
    if (!editor || !issue) return
    setSaveState('saving')
    const { error } = await supabase
      .from('newsletter_sends')
      .update({
        subject,
        hero_image_url: heroImageUrl || null,
        body_json: editor.getJSON(),
        body_html: editor.getHTML(),
        updated_at: new Date().toISOString(),
        ...extra,
      })
      .eq('id', id)
    setSaveState(error ? 'error' : 'saved')
    return { error }
  }

  useEffect(() => {
    if (!issue || issue.status === 'sent') return
    const timeout = setTimeout(() => save(), AUTOSAVE_DELAY_MS)
    return () => clearTimeout(timeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject, heroImageUrl, contentVersion])

  async function handleSend() {
    if (!subject.trim()) {
      setSendState('error')
      setSendMessage('Give it a subject before sending.')
      return
    }
    if (!window.confirm(`Send "${subject}" to ${activeCount ?? 0} active subscriber${activeCount === 1 ? '' : 's'}? This can't be undone.`)) return
    setSendState('working')
    setSendMessage('')
    const { error } = await save()
    if (error) {
      setSendState('error')
      setSendMessage(error.message)
      return
    }
    const { data, error: fnError } = await supabase.functions.invoke('send-newsletter', { body: { issueId: id } })
    if (fnError) {
      const serverMessage = await fnError.context
        ?.json()
        .then((body) => body?.error)
        .catch(() => null)
      setSendState('error')
      setSendMessage(serverMessage || 'Something went wrong — try again in a moment.')
      return
    }
    setIssue((prev) => ({ ...prev, status: 'sent', recipient_count: data.recipientCount, sent_at: new Date().toISOString() }))
    setSendState('idle')
    setSendMessage(`Sent to ${data.recipientCount} subscriber${data.recipientCount === 1 ? '' : 's'}.`)
  }

  async function handleSendTest() {
    if (!subject.trim()) {
      setTestState('error')
      setTestMessage('Give it a subject before sending a test.')
      return
    }
    setTestState('working')
    setTestMessage('')
    const { error } = await save()
    if (error) {
      setTestState('error')
      setTestMessage(error.message)
      return
    }
    const { error: fnError } = await supabase.functions.invoke('send-newsletter', { body: { issueId: id, test: true } })
    if (fnError) {
      const serverMessage = await fnError.context
        ?.json()
        .then((body) => body?.error)
        .catch(() => null)
      setTestState('error')
      setTestMessage(serverMessage || 'Something went wrong — try again in a moment.')
      return
    }
    setTestState('idle')
    setTestMessage('Test sent to your inbox.')
  }

  async function handleHeroUpload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUploadingHero(true)
    try {
      const flattened = await flattenImageBackground(file, EMAIL_BACKGROUND)
      setHeroImageUrl(await uploadPostImage(`newsletter/${id}`, flattened))
    } catch (err) {
      window.alert(`Image upload failed: ${err.message}`)
    } finally {
      setUploadingHero(false)
    }
  }

  async function handleInsertImage(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !editor) return
    try {
      const flattened = await flattenImageBackground(file, EMAIL_BACKGROUND)
      const url = await uploadPostImage(`newsletter/${id}`, flattened)
      editor.chain().focus().setImage({ src: url }).run()
    } catch (err) {
      window.alert(`Image upload failed: ${err.message}`)
    }
  }

  async function handleInsertGallery(event) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!files.length || !editor) return
    try {
      const urls = []
      for (const file of files) {
        const flattened = await flattenImageBackground(file, EMAIL_BACKGROUND)
        urls.push(await uploadPostImage(`newsletter/${id}`, flattened))
      }
      editor.chain().focus().insertContent({ type: 'gallery', attrs: { images: urls } }).run()
    } catch (err) {
      window.alert(`Image upload failed: ${err.message}`)
    }
  }

  if (loadError) return <p className="text-sm text-pink-dwarf">Couldn't load this newsletter ({loadError}).</p>
  if (!issue || !editor) return <p className="text-sm text-wormhole">Loading...</p>

  const sent = issue.status === 'sent'

  return (
    <div>
      <div className="mb-8">
        <PageHeader topic="Admin" title="Edit newsletter" />
        <div className="-mt-8 mb-6 ml-[2px] flex flex-wrap items-center gap-2">
          <span className={`font-display text-[11px] uppercase tracking-[0.15em] ${STATUS_STYLES[issue.status] ?? 'text-wormhole'}`}>
            {issue.status}
          </span>
          {issue.post_id && issue.posts?.title && (
            <span className="flex items-center gap-2">
              <span className="text-wormhole/40">|</span>
              <Link to={`/admin/posts/${issue.post_id}`} className="text-xs text-wormhole underline hover:text-neutron">
                Drafted from: {issue.posts.title}
              </Link>
            </span>
          )}
          {SAVE_LABELS[saveState] && (
            <span className="flex items-center gap-2">
              <span className="text-wormhole/40">|</span>
              <span className="text-xs text-wormhole">{SAVE_LABELS[saveState]}</span>
            </span>
          )}
          {issue.sent_at && (
            <span className="flex items-center gap-2">
              <span className="text-wormhole/40">|</span>
              <span className="text-xs text-wormhole">
                Sent {formatDate(new Date(issue.sent_at).getTime())} to {issue.recipient_count ?? 0} subscriber{issue.recipient_count === 1 ? '' : 's'}
              </span>
            </span>
          )}
          {sendMessage && (
            <span className="flex items-center gap-2">
              <span className="text-wormhole/40">|</span>
              <span className={`text-xs ${sendState === 'error' ? 'text-pink-dwarf' : 'text-wormhole'}`}>{sendMessage}</span>
            </span>
          )}
          {testMessage && (
            <span className="flex items-center gap-2">
              <span className="text-wormhole/40">|</span>
              <span className={`text-xs ${testState === 'error' ? 'text-pink-dwarf' : 'text-wormhole'}`}>{testMessage}</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={handleSendTest} disabled={testState === 'working'} className={buttonClasses('light')}>
            {testState === 'working' ? 'Sending test...' : 'Send test to yourself'}
          </button>
          {!sent && (
            <button type="button" onClick={handleSend} disabled={sendState === 'working'} className={buttonClasses('dark')}>
              {sendState === 'working' ? 'Sending...' : `Send to ${activeCount ?? '...'} subscriber${activeCount === 1 ? '' : 's'}`}
            </button>
          )}
        </div>
      </div>

      {sent ? (
        <NewsletterPreview subject={issue.subject} heroImageUrl={issue.hero_image_url} bodyHtml={issue.body_html} />
      ) : (
        <>
          <div className="mb-8 grid gap-4 rounded-[8px] border border-neutron/10 p-5">
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              className="font-display border-b border-neutron/10 pb-2 text-xl uppercase tracking-tight text-neutron outline-none focus:border-neutron/30"
            />
            <div>
              {/* Always rendered first in the sent email — a dedicated field
                  rather than relying on remembering to insert an image at the
                  top of the body content. */}
              <p className="mb-1 text-xs text-wormhole">Hero image</p>
              <div className="flex items-center gap-3">
                {heroImageUrl && <img src={heroImageUrl} alt="" className="h-14 w-24 rounded object-cover" />}
                <button
                  type="button"
                  onClick={() => heroFileInputRef.current?.click()}
                  disabled={uploadingHero}
                  className="font-display rounded-[4px] border border-neutron/20 px-3 py-1.5 text-xs uppercase tracking-[0.1em] text-wormhole hover:border-neutron/40 disabled:opacity-50"
                >
                  {uploadingHero ? 'Uploading...' : heroImageUrl ? 'Replace' : 'Upload'}
                </button>
                <input ref={heroFileInputRef} type="file" accept="image/*" className="hidden" onChange={handleHeroUpload} />
              </div>
            </div>
          </div>

          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleInsertImage} />
          <input ref={galleryInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleInsertGallery} />

          <div className="-ml-16 flex w-[calc(100%+4rem)] min-h-[48rem] items-start gap-4">
            <NewsletterToolbar
              editor={editor}
              onInsertImage={() => fileInputRef.current?.click()}
              onInsertGallery={() => galleryInputRef.current?.click()}
            />
            <div className="prose-blog min-w-0 flex-1 rounded-[8px] border border-neutron/10 px-6 py-8 text-sm leading-relaxed text-wormhole">
              <TableBubbleMenu editor={editor} />
              <EditorContent editor={editor} />
            </div>
          </div>
        </>
      )}
    </div>
  )
}
