// Node-side mirror of src/lib/blogApi.js, for scripts that run outside
// Vite (so import.meta.env isn't available) — same query logic from
// src/lib/blogQueries.js, with a client built from process.env instead.
import { createClient } from '@supabase/supabase-js'
import * as blogQueries from '../../src/lib/blogQueries.js'
import { loadEnv } from './env.mjs'

let clientPromise = null

async function getClient() {
  if (!clientPromise) {
    clientPromise = loadEnv().then((env) => {
      if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) {
        throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be set')
      }
      return createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY)
    })
  }
  return clientPromise
}

export async function listBlogPosts() {
  return blogQueries.listBlogPosts(await getClient())
}

export async function getBlogPost(slug) {
  return blogQueries.getBlogPost(await getClient(), slug)
}
