import { supabase } from './supabaseClient'

// Rebuilds the live site via a Supabase Edge Function (keeps the Netlify
// build hook URL server-side) — needed because the public blog's
// crawler-facing pages/sitemap/RSS are only regenerated at Netlify build
// time (scripts/prerender-blog.mjs), not on every Supabase write. Real
// visitors see the change immediately regardless, since the live React app
// fetches straight from Supabase.
export async function triggerRebuild() {
  const { error } = await supabase.functions.invoke('trigger-build')
  if (error) throw new Error(error.message)
}
