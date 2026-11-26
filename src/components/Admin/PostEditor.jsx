import { EditorContent, useEditor } from '@tiptap/react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { blogEditorExtensions } from '../../lib/tiptap/extensions'
import { uploadPostImage } from '../../lib/postImages'
import { splitCategoryFromTitle } from '../../lib/postTitle'
import { slugify } from '../../lib/slugify'
import { supabase } from '../../lib/supabaseClient'
import { PageHeader } from '../PageHeader'
import { EditorToolbar } from './EditorToolbar'

const AUTOSAVE_DELAY_MS = 1500
const SAVE_LABELS = { idle: '', saving: 'Saving...', saved: 'Saved', error: "Couldn't save" }

// The site's content pillars — the "Pillar | Title" prefix Nav.jsx's topic
// filter and the "// pillar" badge (splitCategoryFromTitle, postTitle.js)
// both parse back out of the post's own title. Distinct from `categories`
// (the `categories` DB column), which is really a free-form tags list, not
// this small fixed set — confirmed against all 30 real posts.
const PILLARS = ['BTS', 'Event', 'Gaming', 'Journaling', 'Resources', 'Review']

function composeTitle(pillar, titleText) {
  return pillar ? `${pillar} | ${titleText}` : titleText
}

export function PostEditor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const fileInputRef = useRef(null)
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
  const [contentVersion, setContentVersion] = useState(0)
  const [saveState, setSaveState] = useState('idle')
  const [uploadingHero, setUploadingHero] = useState(false)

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
    editor.commands.setContent(postData.body_json ?? '')
  }, [postData, editor])

  async function save(statusOverride) {
    if (!editor || !postData) return
    setSaveState('saving')
    const payload = {
      title: composeTitle(pillar, titleText),
      subtitle: subtitle || null,
      slug,
      categories: tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      hero_image_url: heroImageUrl || null,
      body_json: editor.getJSON(),
      body_html: editor.getHTML(),
      updated_at: new Date().toISOString(),
    }
    if (statusOverride) payload.status = statusOverride
    const { error } = await supabase.from('posts').update(payload).eq('id', id)
    setSaveState(error ? 'error' : 'saved')
  }

  // Debounced autosave — re-arms on every dependency change, so the timer
  // always fires with this render's fresh values, not a stale closure.
  useEffect(() => {
    if (!postData) return
    const timeout = setTimeout(() => save(), AUTOSAVE_DELAY_MS)
    return () => clearTimeout(timeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pillar, titleText, subtitle, slug, tags, heroImageUrl, contentVersion])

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
      <div className="mb-6 flex items-start justify-between gap-4">
        <PageHeader topic="Admin" title="Edit post" />
        <div className="flex items-center gap-3 pt-1">
          <span className="text-xs text-wormhole">{SAVE_LABELS[saveState]}</span>
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="font-display rounded-[4px] border border-neutron/20 px-3 py-1.5 text-xs uppercase tracking-[0.1em] text-wormhole hover:border-neutron/40"
          >
            Back to posts
          </button>
        </div>
      </div>

      <div className="mb-8 grid gap-4 rounded-[8px] border border-neutron/10 p-5">
        <div className="flex gap-3">
          <select
            value={pillar}
            onChange={(e) => handlePillarChange(e.target.value)}
            className="font-display shrink-0 rounded-[4px] border border-neutron/20 px-2 text-xs uppercase tracking-[0.1em] text-neutron outline-none focus:border-neutron/40"
          >
            <option value="">No pillar</option>
            {PILLARS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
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
        <div className="grid grid-cols-2 gap-4">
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
          <label className="text-xs text-wormhole">
            Tags (comma-separated)
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              className="mt-1 w-full rounded-[4px] border border-neutron/20 px-2 py-1.5 text-sm text-neutron outline-none focus:border-neutron/40"
            />
          </label>
        </div>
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

      <EditorToolbar editor={editor} onInsertImage={() => fileInputRef.current?.click()} onInsertTable={insertTable} onInsertDetails={insertDetails} />
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleInsertImage} />

      <div className="prose-blog rounded-[8px] border border-neutron/10 px-6 py-8 text-sm leading-relaxed text-wormhole">
        <EditorContent editor={editor} />
      </div>
    </div>
  )
}
