import Stripe from 'npm:stripe@17'
import { admin, publishableKey } from './common.ts'
type State='operational'|'degraded'|'unknown'
export async function collectStatus() {
 const db=admin(), results:Record<string,State>={}
 const bucket=new Date(Math.floor(Date.now()/30000)*30000).toISOString()
 const {data:cached}=await db.from('service_checks').select('service,state,checked_at').eq('bucket',bucket)
 if(cached?.length===7) {
  for(const row of cached)results[row.service]=row.state as State
  return {checked_at:cached[0].checked_at,results}
 }
 async function probe(name:string,fn:()=>Promise<boolean>){
  try{results[name]=await fn()?'operational':'degraded'}catch{results[name]='degraded'}
 }
 await Promise.all([
  (async()=>{const url=Deno.env.get('SITE_URL');if(!url){results.storefront='unknown';return}
   await probe('storefront',async()=>(await fetch(url,{method:'HEAD',signal:AbortSignal.timeout(5000)})).ok)
  })(),
  probe('database',async()=>{const {error}=await db.from('products').select('id').limit(1);return !error}),
  probe('authentication',async()=>{
   const r=await fetch(Deno.env.get('SUPABASE_URL')!+'/auth/v1/health',{
    headers:{apikey:publishableKey()},
    signal:AbortSignal.timeout(5000)
   });return r.ok
  }),
  (async()=>{const key=Deno.env.get('STRIPE_SECRET_KEY');if(!key){results.payments='unknown';return}
   await probe('payments',async()=>{const stripe=new Stripe(key,{httpClient:Stripe.createFetchHttpClient(),timeout:5000});await stripe.balance.retrieve();return true})
  })(),
  (async()=>{try{
   const {data,error}=await db.from('service_heartbeats').select('checked_at,healthy').eq('service','discord-bot').maybeSingle()
   results.delivery=error||!data?'unknown':Date.now()-Date.parse(data.checked_at)>90000||!data.healthy?'degraded':'operational'
  }catch{results.delivery='unknown'}})(),
  (async()=>{const url=Deno.env.get('LICENSE_HEALTH_URL');if(!url){results.licensing='unknown';return}
   await probe('licensing',async()=>(await fetch(url,{signal:AbortSignal.timeout(5000)})).ok)
  })(),
  probe('support',async()=>(await fetch('https://discord.com/api/v10/invites/GAWF2JyM5z',{signal:AbortSignal.timeout(5000)})).ok)
 ])
 const now=new Date()
 const rows=Object.entries(results).map(([service,state])=>({service,state,bucket,checked_at:now.toISOString()}))
 const {error}=await db.from('service_checks').upsert(rows,{onConflict:'service,bucket',ignoreDuplicates:true})
 if(error)throw error
 return {checked_at:now.toISOString(),results}
}
