import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Hosting-panel variables take precedence over the optional private file.
const envFile=fileURLToPath(new URL('../.env',import.meta.url))
if(existsSync(envFile))process.loadEnvFile(envFile)

const required = ['DISCORD_BOT_TOKEN','DISCORD_GUILD_ID','SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','WEBSITE_URL']
for (const key of required) if (!process.env[key]?.trim()) throw Error('Missing environment variable: '+key+' (set it in the hosting panel or bot root .env)')
function webUrl(value) {
  const url=new URL(value)
  if(url.protocol!=='https:' && !(url.protocol==='http:' && ['localhost','127.0.0.1'].includes(url.hostname))) throw Error('Use HTTPS for website and support URLs.')
  return url.href
}
export const config={
  token:process.env.DISCORD_BOT_TOKEN, guildId:process.env.DISCORD_GUILD_ID,
  supabaseUrl:process.env.SUPABASE_URL, serviceKey:process.env.SUPABASE_SERVICE_ROLE_KEY,
  website:webUrl(process.env.WEBSITE_URL),
  support:webUrl(process.env.SUPPORT_URL || 'https://nexoralabs-store.pages.dev/customer-tools'),
  delivery:process.env.ENABLE_DELIVERY_WORKER==='true'
}
