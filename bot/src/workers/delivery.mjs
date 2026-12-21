import { createClient } from '@supabase/supabase-js'
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DISCORD_BOT_TOKEN } = process.env
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !DISCORD_BOT_TOKEN) throw Error('Missing bot environment variables')
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
async function heartbeat() {
  let healthy=false
  try {
    const response=await fetch('https://discord.com/api/v10/users/@me',{headers:{Authorization:'Bot '+DISCORD_BOT_TOKEN},signal:AbortSignal.timeout(5000)})
    healthy=response.ok
  } catch { /* Report the failed check */ }
  const {error}=await db.from('service_heartbeats').upsert({service:'discord-bot',healthy,checked_at:new Date().toISOString()})
  if(error)console.error('Heartbeat update failed')
}
void heartbeat().catch(()=>console.error('Heartbeat failed'))
setInterval(()=>void heartbeat().catch(()=>console.error('Heartbeat failed')),30000)
async function discord(path, body) {
  const res = await fetch('https://discord.com/api/v10' + path, {method:'POST',headers:{Authorization:'Bot '+DISCORD_BOT_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(body)})
  if (!res.ok) throw Error('Discord request failed: '+res.status)
  return res.json()
}
for (;;) {
  try {
    const {data: jobs, error} = await db.rpc('claim_delivery')
    if (error) throw error
    const job = jobs?.[0]
    if (!job) { await sleep(5000); continue }
    try {
      const channel = await discord('/users/@me/channels', { recipient_id: job.discord_id })
      for (let i=0;i<job.message.length;i+=1900) {
        await discord('/channels/'+channel.id+'/messages',{content:job.message.slice(i,i+1900),allowed_mentions:{parse:[]}})
        await sleep(1100)
      }
      const {error: updateError}=await db.from('delivery_jobs').update({state:'sent',updated_at:new Date().toISOString()}).eq('order_id',job.order_id)
      if(updateError) throw updateError
      await db.from('orders').update({status:'delivered'}).eq('id',job.order_id)
      console.log('Delivered order',job.order_id)
    } catch (e) {
      console.error('Delivery failed',job.order_id,String(e))
      await db.from('delivery_jobs').update({state:job.attempts>=8?'failed':'queued',available_at:new Date(Date.now()+Math.min(3600000,30000*2**job.attempts)).toISOString(),updated_at:new Date().toISOString()}).eq('order_id',job.order_id)
    }
  } catch(e) { console.error('Worker error',String(e)); await sleep(10000) }
}
