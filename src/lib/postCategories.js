import { supabase } from './supabaseClient'

export async function fetchAllCategories() {
  const { data, error } = await supabase.from('posts').select('categories')
  if (error) throw new Error(error.message)
  const set = new Set()
  for (const row of data) {
    for (const category of row.categories ?? []) set.add(category)
  }
  return [...set].sort()
}
