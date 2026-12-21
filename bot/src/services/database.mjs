import { createClient } from '@supabase/supabase-js'
import { config } from '../config.mjs'
export const db=createClient(config.supabaseUrl,config.serviceKey,{auth:{persistSession:false,autoRefreshToken:false}})
export async function account(discordId) {
  const {data,error}=await db.rpc('bot_discord_account',{p_discord_id:discordId})
  if(error)throw error
  return data?.[0] || null
}
export function checked(result) {
  if(result.error)throw result.error
  return result.data
}
