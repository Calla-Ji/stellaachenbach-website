// Confirms every post's body_json round-trips cleanly through the admin
// editor's TipTap schema (src/lib/tiptap/extensions.js) without the
// ProseMirror schema rejecting a node type (a hard crash) or silently
// dropping an attribute it doesn't recognize (no crash, but data loss).
// Re-run this after any change to extensions.js.
import { getSchema } from '@tiptap/core'
import { createClient } from '@supabase/supabase-js'
import { blogEditorExtensions } from '../src/lib/tiptap/extensions.js'
import { loadEnv } from './lib/env.mjs'

function diffAttrs(path, before, after, issues) {
  // Only flags a *real* value (present and non-null in the original) that
  // changed or disappeared — the schema filling in its own declared
  // default (undefined -> null) for a key the original simply never had
  // is expected, harmless ProseMirror behavior, not data loss.
  for (const key of Object.keys(before ?? {})) {
    const b = before[key]
    if (b === null || b === undefined) continue
    const a = after?.[key]
    if (JSON.stringify(b) !== JSON.stringify(a)) {
      issues.push(`${path}: attrs.${key} changed (${JSON.stringify(b)} -> ${JSON.stringify(a)})`)
    }
  }
}

function diffNode(path, before, after, issues) {
  if (before.type !== after?.type) {
    issues.push(`${path}: node type changed (${before.type} -> ${after?.type})`)
    return
  }
  diffAttrs(path, before.attrs, after.attrs, issues)
  const beforeContent = before.content ?? []
  const afterContent = after.content ?? []
  if (beforeContent.length !== afterContent.length) {
    issues.push(`${path}: child count changed (${beforeContent.length} -> ${afterContent.length})`)
  }
  beforeContent.forEach((child, i) => {
    if (afterContent[i]) diffNode(`${path}>${child.type}[${i}]`, child, afterContent[i], issues)
  })
}

async function main() {
  const env = await loadEnv()
  const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY)
  const { data: posts, error } = await supabase.from('posts').select('slug, body_json')
  if (error) throw new Error(error.message)

  const schema = getSchema(blogEditorExtensions)
  let failures = 0

  for (const post of posts) {
    try {
      const pmNode = schema.nodeFromJSON(post.body_json)
      const roundTripped = pmNode.toJSON()
      const issues = []
      diffNode(post.slug, post.body_json, roundTripped, issues)
      if (issues.length) {
        failures++
        console.log(`FIDELITY ISSUES — ${post.slug} (${issues.length}):`)
        issues.slice(0, 5).forEach((i) => console.log(`  ${i}`))
        if (issues.length > 5) console.log(`  ...and ${issues.length - 5} more`)
      } else {
        console.log(`OK — ${post.slug}`)
      }
    } catch (err) {
      failures++
      console.log(`SCHEMA ERROR — ${post.slug}: ${err.message}`)
    }
  }

  console.log(`\n${posts.length - failures}/${posts.length} posts round-trip cleanly through the editor schema.`)
  if (failures) process.exit(1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
