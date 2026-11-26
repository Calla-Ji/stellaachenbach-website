import { createClient } from '@supabase/supabase-js'

// Single shared client for the whole app — the public blog reads with it
// anonymously (RLS restricts anon reads to published posts only), and once
// the admin signs in via magic link, the same client carries their session
// so writes are authorized by their JWT instead of a separate credential.
export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)
