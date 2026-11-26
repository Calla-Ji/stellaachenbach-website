// Drop-in replacement for paragraphApi.js, backed by Supabase instead of
// Paragraph. Returns the same shape the existing blog components expect
// (including `staticHtml`, and `publishedAt`/`updatedAt` as epoch-ms, since
// callers do `Number(post.publishedAt)` the way Paragraph's API returned it)
// so BlogIndex/BlogPost/BlogPostCard/Nav need no changes beyond the import.
import * as blogQueries from './blogQueries'
import { supabase } from './supabaseClient'

export function listBlogPosts() {
  return blogQueries.listBlogPosts(supabase)
}

export function getBlogPost(slug) {
  return blogQueries.getBlogPost(supabase, slug)
}
