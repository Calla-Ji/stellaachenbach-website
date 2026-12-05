import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabaseClient'

// Same reasoning as NewPostRedirect — a blank draft needs a real row
// (and therefore a real id) before the editor has anything to autosave
// against.
export function NewNewsletterRedirect() {
  const navigate = useNavigate()
  const started = useRef(false) // guards StrictMode's double-invoked effect in dev

  useEffect(() => {
    if (started.current) return
    started.current = true
    supabase
      .from('newsletter_sends')
      .insert({ subject: '', body_json: { type: 'doc', content: [{ type: 'paragraph' }] }, body_html: '', status: 'draft' })
      .select('id')
      .single()
      .then(({ data, error }) => {
        if (error) {
          window.alert(`Couldn't create a new newsletter: ${error.message}`)
          navigate('/admin/newsletter', { replace: true })
          return
        }
        navigate(`/admin/newsletter/${data.id}`, { replace: true })
      })
  }, [navigate])

  return <p className="text-sm text-wormhole">Creating draft...</p>
}
