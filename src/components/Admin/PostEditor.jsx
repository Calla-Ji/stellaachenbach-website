import { EditorContent, useEditor } from '@tiptap/react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { buttonClasses } from '../../lib/buttonStyles'
import { excerptFromHtml } from '../../lib/excerpt'
import { blogEditorExtensions } from '../../lib/tiptap/extensions'
import { formatDate } from '../../lib/formatDate'
import { uploadPostImage } from '../../lib/postImages'
import { splitCategoryFromTitle } from '../../lib/postTitle'
import { slugify } from '../../lib/slugify'
import { supabase } from '../../lib/supabaseClient'
import { triggerRebuild } from '../../lib/triggerRebuild'
import { SITE_URL } from '../../lib/useDocumentMeta'
import { PageHeader } from '../PageHeader'
import { ArweaveArchivePanel } from './ArweaveArchivePanel'
import { EditorToolbar } from './EditorToolbar'
import { TableBubbleMenu } from './TableBubbleMenu'
import { PillarPicker } from './PillarPicker'

const AUTOSAVE_DELAY_MS = 1500
const SAVE_LABELS = { idle: '', saving: 'Saving...', saved: 'Saved', error: "Couldn't save" }

// datetime-local inputs want/give local time with no timezone and no
// seconds ("2026-12-01T09:30") — these convert to/from the UTC ISO strings
// the DB actually stores.
function toDatetimeLocal(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

// The site's content pillars — the "Pillar | Title" prefix Nav.jsx's topic
// filter and the "// pillar" badge (splitCategoryFromTitle, postTitle.js)
// both parse back out of the post's own title. Distinct from `categories`
// (the `categories` DB column), which is really a free-form tags list, not
// this small fixed set — confirmed against all 30 real posts.
const STATUS_STYLES = {
  draft: 'text-wormhole',
  scheduled: 'text-pink-dwarf',
  published: 'text-neutron',
}

const ACTION_BUTTON_CLASSES = buttonClasses('dark')

function composeTitle(pillar, titleText) {
  return pillar ? `${pillar} | ${titleText}` : titleText
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// A standalone, self-contained snapshot (no dependency on the site's own
// compiled CSS) — the point of archiving to Arweave is a readable permanent
// copy, not a pixel-perfect replica of the live page.
function buildArchiveHtml({ title, subtitle, heroImageUrl, bodyHtml }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  body { font-family: Georgia, 'Times New Roman', serif; max-width: 720px; margin: 40px auto; padding: 0 20px; line-height: 1.6; color: #131718; }
  h1 { font-family: system-ui, sans-serif; text-transform: uppercase; letter-spacing: 0.02em; }
  img { max-width: 100%; height: auto; border-radius: 4px; }
  .subtitle { color: #555; }
</style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  ${subtitle ? `<p class="subtitle">${escapeHtml(subtitle)}</p>` : ''}
  ${heroImageUrl ? `<img src="${escapeHtml(heroImageUrl)}" alt="" />` : ''}
  <div>${bodyHtml}</div>
</body>
</html>`
}

export function PostEditor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const fileInputRef = useRef(null)
  const galleryInputRef = useRef(null)
  const heroFileInputRef = useRef(null)

  const [postData, setPostData] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [pillar, setPillar] = useState('')
  const [titleText, setTitleText] = useState('')
  const [subtitle, setSubtitle] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [tags, setTags] = useState('')
  const [heroImageUrl, setHeroImageUrl] = useState('')
  const [status, setStatus] = useState('draft')
  const [publishedAt, setPublishedAt] = useState(null)
  const [seoTitle, setSeoTitle] = useState('')
  const [seoDescription, setSeoDescription] = useState('')
  const [seoImageUrl, setSeoImageUrl] = useState('')
  const [arweaveTxId, setArweaveTxId] = useState(null)
  const [arweaveVersion, setArweaveVersion] = useState(0)
  const [contentHash, setContentHash] = useState(null)
  const [contentVersion, setContentVersion] = useState(0)
  const [saveState, setSaveState] = useState('idle')
  const [uploadingHero, setUploadingHero] = useState(false)
  const [uploadingSeoImage, setUploadingSeoImage] = useState(false)
  const [publishState, setPublishState] = useState('idle') // idle | working | error
  const [publishMessage, setPublishMessage] = useState('')
  const [scheduleDraft, setScheduleDraft] = useState('')
  const [showScheduleInput, setShowScheduleInput] = useState(false)
  const seoImageFileInputRef = useRef(null)

  const editor = useEditor({
    extensions: blogEditorExtensions,
    content: '',
    editorProps: {
      // These land on the real contenteditable element itself (unlike
      // props passed to <EditorContent>, which only reach its wrapper div)
      // — Grammarly and similar extensions key off exactly these to decide
      // whether to attach their own overlay UI to a text field.
      attributes: {
        'data-gramm': 'false',
        'data-gramm_editor': 'false',
        'data-enable-grammarly': 'false',
      },
    },
  })

  useEffect(() => {
    if (!editor) return
    const bump = () => setContentVersion((v) => v + 1)
    editor.on('update', bump)
    return () => editor.off('update', bump)
  }, [editor])

  // Initial load.
  useEffect(() => {
    let cancelled = false
    supabase
      .from('posts')
      .select('*')
      .eq('id', id)
      .single()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) setLoadError(error.message)
        else setPostData(data)
      })
    return () => {
      cancelled = true
    }
  }, [id])

  // Populate fields + editor content once both the row and the editor exist.
  // slugTouched stays false here (even for an existing post) so the slug
  // keeps auto-following the title until she types into the slug field
  // herself — editing a published post's title changes its URL too, as a
  // result; typing directly into the slug field decouples it from then on.
  useEffect(() => {
    if (!postData || !editor) return
    const { category, title: restTitle } = splitCategoryFromTitle(postData.title)
    setPillar(category ?? '')
    setTitleText(restTitle ?? '')
    setSubtitle(postData.subtitle ?? '')
    setSlug(postData.slug)
    setTags((postData.categories ?? []).join(', '))
    setHeroImageUrl(postData.hero_image_url ?? '')
    setStatus(postData.status)
    setPublishedAt(postData.published_at)
    setSeoTitle(postData.seo_title ?? '')
    setSeoDescription(postData.seo_description ?? '')
    setSeoImageUrl(postData.seo_image_url ?? '')
    setArweaveTxId(postData.arweave_tx_id ?? null)
    setArweaveVersion(postData.arweave_version ?? 0)
    setContentHash(postData.content_hash ?? null)
    editor.commands.setContent(postData.body_json ?? '')
  }, [postData, editor])

  async function save(extra = {}) {
    if (!editor || !postData) return
    setSaveState('saving')
    const bodyHtml = editor.getHTML()
    const payload = {
      title: composeTitle(pillar, titleText),
      subtitle: subtitle || null,
      slug,
      categories: tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      hero_image_url: heroImageUrl || null,
      seo_title: seoTitle || null,
      seo_description: seoDescription || null,
      seo_image_url: seoImageUrl || null,
      body_json: editor.getJSON(),
      body_html: bodyHtml,
      // Computed here (once, on save) rather than by every reader of the
      // blog index re-fetching this post's full body just to derive the
      // same 3 sentences — see migration 0009.
      excerpt: excerptFromHtml(bodyHtml, 3) || null,
      updated_at: new Date().toISOString(),
      ...extra,
    }
    const { error } = await supabase.from('posts').update(payload).eq('id', id)
    setSaveState(error ? 'error' : 'saved')
    return { error }
  }

  // Debounced autosave — re-arms on every dependency change, so the timer
  // always fires with this render's fresh values, not a stale closure. Never
  // touches status/published_at — those only change via the explicit
  // publish/schedule/unpublish actions below.
  useEffect(() => {
    if (!postData) return
    const timeout = setTimeout(() => save(), AUTOSAVE_DELAY_MS)
    return () => clearTimeout(timeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pillar, titleText, subtitle, slug, tags, heroImageUrl, seoTitle, seoDescription, seoImageUrl, contentVersion])

  async function handlePublishNow() {
    setPublishState('working')
    setPublishMessage('')
    const nowIso = new Date().toISOString()
    const { error } = await save({ status: 'published', published_at: nowIso })
    if (error) {
      setPublishState('error')
      setPublishMessage(error.message)
      return
    }
    setStatus('published')
    setPublishedAt(nowIso)
    try {
      await triggerRebuild()
      setPublishState('idle')
      setPublishMessage('Published — site rebuild triggered.')
    } catch (err) {
      setPublishState('error')
      setPublishMessage(`Published, but the rebuild trigger failed (${err.message}) — the site needs a manual rebuild to show it to non-JS crawlers.`)
    }
  }

  async function handleUnpublish() {
    setPublishState('working')
    setPublishMessage('')
    const { error } = await save({ status: 'draft' })
    if (error) {
      setPublishState('error')
      setPublishMessage(error.message)
      return
    }
    setStatus('draft')
    try {
      await triggerRebuild()
      setPublishState('idle')
      setPublishMessage('Unpublished — site rebuild triggered.')
    } catch (err) {
      setPublishState('error')
      setPublishMessage(`Unpublished, but the rebuild trigger failed (${err.message}) — the live snapshot will linger until a manual rebuild.`)
    }
  }

  async function handleConfirmSchedule() {
    if (!scheduleDraft) return
    setPublishState('working')
    setPublishMessage('')
    const iso = new Date(scheduleDraft).toISOString()
    const { error } = await save({ status: 'scheduled', published_at: iso })
    if (error) {
      setPublishState('error')
      setPublishMessage(error.message)
      return
    }
    setStatus('scheduled')
    setPublishedAt(iso)
    setShowScheduleInput(false)
    setPublishState('idle')
    setPublishMessage("Scheduled — it'll go live and rebuild the site automatically (checked every 5 minutes).")
  }

  async function buildArweaveSnapshot() {
    await save()
    return buildArchiveHtml({
      title: composeTitle(pillar, titleText),
      subtitle,
      heroImageUrl,
      bodyHtml: editor.getHTML(),
    })
  }

  async function handleArchived({ txId, hash }) {
    const nextVersion = arweaveVersion + 1
    const { error } = await supabase
      .from('posts')
      .update({ arweave_tx_id: txId, arweave_version: nextVersion, content_hash: hash })
      .eq('id', id)
    if (error) throw new Error(error.message)
    setArweaveTxId(txId)
    setArweaveVersion(nextVersion)
    setContentHash(hash)
  }

  async function handleMoveToTrash() {
    if (!window.confirm('Move this post to Trash? It stays recoverable there for 30 days.')) return
    setPublishState('working')
    setPublishMessage('')
    const wasPublished = status === 'published'
    const { error } = await save({ deleted_at: new Date().toISOString() })
    if (error) {
      setPublishState('error')
      setPublishMessage(error.message)
      return
    }
    if (wasPublished) {
      try {
        await triggerRebuild()
      } catch {
        // Non-fatal — the post is already gone from the admin's eyes either way.
      }
    }
    navigate('/admin')
  }

  async function handleRebuildNow() {
    setPublishState('working')
    setPublishMessage('')
    try {
      await triggerRebuild()
      setPublishState('idle')
      setPublishMessage('Site rebuild triggered.')
    } catch (err) {
      setPublishState('error')
      setPublishMessage(`Rebuild trigger failed (${err.message}).`)
    }
  }

  // Pre-fills a newsletter draft from this post (hero image, title,
  // subtitle, a link back) and hands off to the newsletter editor to add
  // anything else around it — not an auto-send, since she wants to compose
  // freely rather than always just re-advertising the post verbatim.
  async function handleDraftNewsletter() {
    const postUrl = `${SITE_URL}/blog/${slug}`
    // A few real sentences of the post itself, not just the (often thin or
    // missing) subtitle — same helper the blog index's own hero blurb uses,
    // just pulling more sentences since there's no card-sized space
    // constraint in an email body.
    const bodyExcerpt = excerptFromHtml(editor.getHTML(), 4)
    // No heading here for the title — the sent email already always
    // displays the subject as a title right under "// Newsletter" (see
    // send-newsletter), so repeating it in the body would be redundant.
    const content = {
      type: 'doc',
      content: [
        ...(subtitle ? [{ type: 'paragraph', content: [{ type: 'text', text: subtitle, marks: [{ type: 'bold' }] }] }] : []),
        ...(bodyExcerpt ? [{ type: 'paragraph', content: [{ type: 'text', text: bodyExcerpt }] }] : []),
        { type: 'ctaButton', attrs: { label: 'Read Now', href: postUrl } },
      ],
    }
    const { data, error } = await supabase
      .from('newsletter_sends')
      .insert({
        subject: composeTitle(pillar, titleText),
        post_id: id,
        hero_image_url: heroImageUrl || null,
        body_json: content,
        body_html: '',
        status: 'draft',
      })
      .select('id')
      .single()
    if (error) {
      window.alert(`Couldn't create newsletter draft: ${error.message}`)
      return
    }
    navigate(`/admin/newsletter/${data.id}`)
  }

  function handleTitleTextChange(value) {
    setTitleText(value)
    if (!slugTouched) setSlug(slugify(composeTitle(pillar, value)))
  }

  function handlePillarChange(value) {
    setPillar(value)
    if (!slugTouched) setSlug(slugify(composeTitle(value, titleText)))
  }

  async function handleHeroUpload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !slug) return
    setUploadingHero(true)
    try {
      setHeroImageUrl(await uploadPostImage(slug, file))
    } catch (err) {
      window.alert(`Image upload failed: ${err.message}`)
    } finally {
      setUploadingHero(false)
    }
  }

  async function handleSeoImageUpload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !slug) return
    setUploadingSeoImage(true)
    try {
      setSeoImageUrl(await uploadPostImage(slug, file))
    } catch (err) {
      window.alert(`Image upload failed: ${err.message}`)
    } finally {
      setUploadingSeoImage(false)
    }
  }

  async function handleInsertImage(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !slug || !editor) return
    try {
      const url = await uploadPostImage(slug, file)
      editor
        .chain()
        .focus()
        .insertContent({ type: 'figure', content: [{ type: 'image', attrs: { src: url } }] })
        .run()
    } catch (err) {
      window.alert(`Image upload failed: ${err.message}`)
    }
  }

  async function handleInsertGallery(event) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!files.length || !slug || !editor) return
    try {
      const urls = await Promise.all(files.map((file) => uploadPostImage(slug, file)))
      editor
        .chain()
        .focus()
        .insertContent({ type: 'gallery', content: urls.map((src) => ({ type: 'image', attrs: { src } })) })
        .run()
    } catch (err) {
      window.alert(`Gallery upload failed: ${err.message}`)
    }
  }

  function insertTable() {
    editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
  }

  function insertDetails() {
    editor
      ?.chain()
      .focus()
      .insertContent({
        type: 'details',
        content: [
          { type: 'detailsSummary', content: [{ type: 'text', text: 'Summary' }] },
          { type: 'detailsContent', content: [{ type: 'paragraph' }] },
        ],
      })
      .run()
  }

  if (loadError) return <p className="text-sm text-pink-dwarf">Couldn't load this post ({loadError}).</p>
  if (!postData || !editor) return <p className="text-sm text-wormhole">Loading...</p>

  return (
    <div>
      <div className="mb-8">
        <PageHeader topic="Admin" title="Edit post" />
        {/* Status/saved/published-date line, right under the title instead
            of its own bordered card — each present segment joined by a
            plain "|" rather than wrapping every piece in its own card. */}
        {/* ml-1: the box edges are already pixel-flush with the title above,
            but the huge size/tracking contrast between "Edit post" and this
            tiny heavily-letter-spaced line reads as slightly misaligned to
            the eye, even though it measures identical — this is a purely
            cosmetic nudge to compensate for that illusion, not a real offset fix. */}
        <div className="-mt-8 mb-6 ml-[2px] flex flex-wrap items-center gap-2">
          {[
            { text: status, className: `font-display text-[11px] uppercase tracking-[0.15em] ${STATUS_STYLES[status] ?? 'text-wormhole'}` },
            SAVE_LABELS[saveState] && { text: SAVE_LABELS[saveState], className: 'text-xs text-wormhole' },
            publishedAt && {
              text: `${status === 'scheduled' ? 'Scheduled for' : 'Published'} ${formatDate(new Date(publishedAt).getTime())}`,
              className: 'text-xs text-wormhole',
            },
            publishMessage && { text: publishMessage, className: `text-xs ${publishState === 'error' ? 'text-pink-dwarf' : 'text-wormhole'}` },
          ]
            .filter(Boolean)
            .map((segment, i) => (
              <span key={i} className="flex items-center gap-2">
                {i > 0 && <span className="text-wormhole/40">|</span>}
                <span className={segment.className}>{segment.text}</span>
              </span>
            ))}
        </div>

        {/* Plain toolbar, not a bordered card — the card was squeezing this
            flex-wrap row of buttons into a narrow box, which is what made
            it wrap onto multiple lines so readily. */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {status !== 'published' && (
            <button type="button" onClick={handlePublishNow} disabled={publishState === 'working'} className={ACTION_BUTTON_CLASSES}>
              Publish now
            </button>
          )}
          {status === 'draft' && !showScheduleInput && (
            <button
              type="button"
              onClick={() => {
                setScheduleDraft(toDatetimeLocal(publishedAt))
                setShowScheduleInput(true)
              }}
              className={ACTION_BUTTON_CLASSES}
            >
              Schedule...
            </button>
          )}
          {showScheduleInput && (
            <>
              <input
                type="datetime-local"
                value={scheduleDraft}
                onChange={(e) => setScheduleDraft(e.target.value)}
                className="h-10 rounded-[4px] border border-neutron/20 px-3 text-xs text-neutron outline-none focus:border-neutron/40"
              />
              <button
                type="button"
                onClick={handleConfirmSchedule}
                disabled={!scheduleDraft || publishState === 'working'}
                className={ACTION_BUTTON_CLASSES}
              >
                Confirm schedule
              </button>
              <button type="button" onClick={() => setShowScheduleInput(false)} className={ACTION_BUTTON_CLASSES}>
                Cancel
              </button>
            </>
          )}
          {(status === 'scheduled' || status === 'published') && (
            <button type="button" onClick={handleUnpublish} disabled={publishState === 'working'} className={ACTION_BUTTON_CLASSES}>
              {status === 'scheduled' ? 'Back to draft' : 'Unpublish'}
            </button>
          )}
          {status === 'published' && (
            <button type="button" onClick={handleDraftNewsletter} className={ACTION_BUTTON_CLASSES}>
              Draft as newsletter
            </button>
          )}
          <button type="button" onClick={handleRebuildNow} disabled={publishState === 'working'} className={ACTION_BUTTON_CLASSES}>
            Rebuild site
          </button>
          <button type="button" onClick={handleMoveToTrash} disabled={publishState === 'working'} className={buttonClasses('danger')}>
            Move to trash
          </button>
        </div>
      </div>

      <div className="mb-8 grid gap-4 rounded-[8px] border border-neutron/10 p-5">
        <div className="flex gap-3">
          <PillarPicker value={pillar} onChange={handlePillarChange} />
          <input
            value={titleText}
            onChange={(e) => handleTitleTextChange(e.target.value)}
            placeholder="Title"
            className="font-display flex-1 border-b border-neutron/10 pb-2 text-xl uppercase tracking-tight text-neutron outline-none focus:border-neutron/30"
          />
        </div>
        <input
          value={subtitle}
          onChange={(e) => setSubtitle(e.target.value)}
          placeholder="Subtitle"
          className="border-b border-neutron/10 pb-2 text-sm text-wormhole outline-none focus:border-neutron/30"
        />
        <label className="text-xs text-wormhole">
          Slug
          <input
            value={slug}
            onChange={(e) => {
              setSlugTouched(true)
              setSlug(e.target.value)
            }}
            className="mt-1 w-full rounded-[4px] border border-neutron/20 px-2 py-1.5 text-sm text-neutron outline-none focus:border-neutron/40"
          />
        </label>
        <div>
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

      <div className="mb-8 grid gap-4 rounded-[8px] border border-neutron/10 p-5">
        <div>
          <p className="font-display text-[11px] uppercase tracking-[0.15em] text-wormhole">SEO overrides (optional)</p>
          <p className="mt-1 text-xs text-wormhole/70">
            Leave these blank to use the title/subtitle/hero image above — only fill one in if you want the search result or
            share preview to read differently than the post itself.
          </p>
        </div>
        <label className="text-xs text-wormhole">
          Title
          <span className="ml-1 text-wormhole/60">— shown as the blue link text in Google results and the headline when this post's link is shared</span>
          <input
            value={seoTitle}
            onChange={(e) => setSeoTitle(e.target.value)}
            placeholder={composeTitle(pillar, titleText) || 'Defaults to the post title'}
            className="mt-1 w-full rounded-[4px] border border-neutron/20 px-2 py-1.5 text-sm text-neutron outline-none focus:border-neutron/40"
          />
        </label>
        <label className="text-xs text-wormhole">
          Description
          <span className="ml-1 text-wormhole/60">— the one or two lines of body text under that title, in both places</span>
          <textarea
            value={seoDescription}
            onChange={(e) => setSeoDescription(e.target.value)}
            placeholder={subtitle || 'Defaults to the subtitle, or an excerpt of the post body'}
            rows={2}
            className="mt-1 w-full rounded-[4px] border border-neutron/20 px-2 py-1.5 text-sm text-neutron outline-none focus:border-neutron/40"
          />
        </label>
        <div>
          <p className="mb-1 text-xs text-wormhole">
            Social share image <span className="text-wormhole/60">— the preview photo on Slack/Twitter/iMessage/LinkedIn links (defaults to the hero image above)</span>
          </p>
          <div className="flex items-center gap-3">
            {seoImageUrl && <img src={seoImageUrl} alt="" className="h-14 w-24 rounded object-cover" />}
            <button
              type="button"
              onClick={() => seoImageFileInputRef.current?.click()}
              disabled={uploadingSeoImage}
              className={ACTION_BUTTON_CLASSES}
            >
              {uploadingSeoImage ? 'Uploading...' : seoImageUrl ? 'Replace' : 'Upload'}
            </button>
            {seoImageUrl && (
              <button type="button" onClick={() => setSeoImageUrl('')} className={ACTION_BUTTON_CLASSES}>
                Clear
              </button>
            )}
            <input ref={seoImageFileInputRef} type="file" accept="image/*" className="hidden" onChange={handleSeoImageUpload} />
          </div>
        </div>
      </div>

      <ArweaveArchivePanel
        getContent={buildArweaveSnapshot}
        existingTxId={arweaveTxId}
        existingHash={contentHash}
        onArchived={handleArchived}
      />

      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleInsertImage} />
      <input ref={galleryInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleInsertGallery} />

      {/* -ml-16/w-[calc(100%+4rem)] add the toolbar's own width (w-12) plus the
          gap (gap-4) as extra space on the left, so the content box keeps its
          original width instead of sharing it with the toolbar. min-h-[48rem]
          gives this row just enough room for the toolbar's own ~741px of
          stacked buttons (17 buttons + 3 dividers + gaps + padding) plus the
          top-4 sticky offset — a sticky child can only move within its
          containing block's height, and on a short draft the toolbar would
          otherwise BE the tallest thing in the row, leaving it no room to
          slide into its stuck position. Sized to the toolbar's own known,
          fixed height rather than min-h-screen, which forced every page to
          a full viewport tall regardless of actual content. */}
      <div className="-ml-16 flex w-[calc(100%+4rem)] min-h-[48rem] items-start gap-4">
        <EditorToolbar
          editor={editor}
          onInsertImage={() => fileInputRef.current?.click()}
          onInsertGallery={() => galleryInputRef.current?.click()}
          onInsertTable={insertTable}
          onInsertDetails={insertDetails}
        />
        <div className="prose-blog min-w-0 flex-1 rounded-[8px] border border-neutron/10 px-6 py-8 text-sm leading-relaxed text-wormhole">
          <TableBubbleMenu editor={editor} />
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  )
}
