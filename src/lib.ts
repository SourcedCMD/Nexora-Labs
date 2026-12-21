import { createClient } from '@supabase/supabase-js'
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const supabase = url && key ? createClient(url, key, { auth: { flowType: 'pkce', detectSessionInUrl: true } }) : null
export type Product = { id: string; slug: string; name: string; description: string; details: string; price_cents: number; active: boolean; is_demo: boolean; features: string[]; category: string; preview_video_url?: string | null }
export type Order = { id: string; created_at: string; total_cents: number; status: string; items: { name: string; quantity: number }[] }
export const money = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100)
export async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Supabase is not configured yet.')
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (error) {
    let message=error.message
    const response=(error as {context?: Response}).context
    if(response instanceof Response) {
      try { const body=await response.clone().json(); if(typeof body.error==='string') message=body.error } catch { /* keep default */ }
    }
    throw new Error(message)
  }
  return data as T
}
