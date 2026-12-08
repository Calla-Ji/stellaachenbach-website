import { useEffect, useState } from 'react'
import { Route, Routes } from 'react-router-dom'
import { ADMIN_EMAIL } from '../../lib/adminConfig'
import { supabase } from '../../lib/supabaseClient'
import { LoadingScreen } from '../LoadingScreen'
import { AdminLayout } from './AdminLayout'
import { Analytics } from './Analytics'
import { AdminLogin } from './AdminLogin'
import { NewNewsletterRedirect } from './NewNewsletterRedirect'
import { NewPostRedirect } from './NewPostRedirect'
import { NewsletterEditor } from './NewsletterEditor'
import { NewsletterList } from './NewsletterList'
import { PostEditor } from './PostEditor'
import { PostList } from './PostList'
import { SubscriberList } from './SubscriberList'

export default function AdminApp() {
  const [session, setSession] = useState(undefined) // undefined = not checked yet, null = signed out

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession))
    return () => subscription.unsubscribe()
  }, [])

  if (session === undefined) return <LoadingScreen />
  if (!session) return <AdminLogin />

  const isAdmin = session.user.email === ADMIN_EMAIL
  if (!isAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-supernova px-6 text-center">
        <p className="text-sm text-wormhole">This account isn't authorized for admin access.</p>
        <button
          type="button"
          onClick={() => supabase.auth.signOut()}
          className="font-display rounded-[4px] border border-neutron px-4 py-1.5 text-xs uppercase tracking-[0.1em] text-neutron"
        >
          Sign out
        </button>
      </div>
    )
  }

  // Absolute paths, not `index`/relative nesting — this <Routes> isn't
  // rendered under a parent <Route path="/admin/*"> (App.jsx short-circuits
  // to AdminApp directly, outside the public route tree), so there's no
  // matched-parent context for relative paths to resolve against.
  return (
    <AdminLayout>
      <Routes>
        <Route path="/admin" element={<PostList />} />
        <Route path="/admin/posts/new" element={<NewPostRedirect />} />
        <Route path="/admin/posts/:id" element={<PostEditor />} />
        <Route path="/admin/analytics" element={<Analytics />} />
        <Route path="/admin/subscribers" element={<SubscriberList />} />
        <Route path="/admin/newsletter" element={<NewsletterList />} />
        <Route path="/admin/newsletter/new" element={<NewNewsletterRedirect />} />
        <Route path="/admin/newsletter/:id" element={<NewsletterEditor />} />
      </Routes>
    </AdminLayout>
  )
}
