import { supabase } from './supabaseClient'

export async function uploadPostImage(slug, file) {
  const ext = file.name.split('.').pop() || 'jpg'
  const path = `${slug}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  const { error } = await supabase.storage.from('post-images').upload(path, file, { contentType: file.type })
  if (error) throw new Error(error.message)
  const { data } = supabase.storage.from('post-images').getPublicUrl(path)
  return data.publicUrl
}
