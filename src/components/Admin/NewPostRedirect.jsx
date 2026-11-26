import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabaseClient'

// A blank draft needs a real row (and therefore a real id) to exist before
// the editor has anything to autosave against — this creates one and hands
// off to the normal editor route immediately, rather than giving the
// editor an "unsaved new post" mode to special-case everywhere.
export function NewPostRedirect() {
  const navigate = useNavigate()
  const started = useRef(false) // guards StrictMode's double-invoked effect in dev

  useEffect(() => {
    if (started.current) return
    started.current = true
    supabase
      .from('posts')
      .insert({
        title: 'Untitled',
        slug: `untitled-${Date.now()}`,
        body_json: { type: 'doc', content: [{ type: 'paragraph' }] },
        body_html: '',
        status: 'draft',
      })
      .select('id')
      .single()
      .then(({ data, error }) => {
        if (error) {
          window.alert(`Couldn't create a new post: ${error.message}`)
          navigate('/admin', { replace: true })
          return
        }
        navigate(`/admin/posts/${data.id}`, { replace: true })
      })
  }, [navigate])

  return <p className="text-sm text-wormhole">Creating draft...</p>
}
