// Must match the email in supabase/migrations/0001_init.sql's RLS policies —
// this constant only gates the UI (which screen renders); Supabase's RLS is
// the real enforcement, so even a tampered client can't read/write beyond
// what the authenticated user's own JWT is allowed to.
export const ADMIN_EMAIL = 'contact@stellaachenbach.com'
