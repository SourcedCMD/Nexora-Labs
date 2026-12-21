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
  if(!url.hostname.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label)))throw Error('Invalid hostname')
  return url.href
}
function websiteUrl(value) {
  try{return webUrl(value)}catch{
    console.warn('Invalid WEBSITE_URL. Using the Nexora Pages address.')
    return 'https://nexoralabs-store.pages.dev/'
  }
}
export const config={
  token:process.env.DISCORD_BOT_TOKEN, guildId:process.env.DISCORD_GUILD_ID,
  supabaseUrl:process.env.SUPABASE_URL, serviceKey:process.env.SUPABASE_SERVICE_ROLE_KEY,
  website:websiteUrl(process.env.WEBSITE_URL),
  support:webUrl(process.env.SUPPORT_URL || 'https://nexoralabs-store.pages.dev/customer-tools'),
  delivery:process.env.ENABLE_DELIVERY_WORKER==='true'
}
